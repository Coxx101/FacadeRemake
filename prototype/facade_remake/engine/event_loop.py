"""
GameEventLoop - 异步事件循环
管理所有 asyncio 逻辑：双轨道（input/push/consumer）、事件队列、任务管理
支持事件订阅机制，用于 WebSocket 集成
"""
import asyncio
from typing import Optional, Callable, Dict, List, Any

from facade_remake.engine.game_engine import GameEngine, PLAYER_TURN_TIMEOUT, calc_reading_delay
from facade_remake.engine.output import (
    init_labels, game_banner, waiting_for_player, reading_delay_info, nudge_message,
    game_over, game_interrupted, player_input_prompt,
    narrator_text, character_speaking_hint
)


class GameEventLoop:
    def __init__(self, engine: GameEngine, console_input: bool = True):
        self.console_input = console_input
        self._tasks = []
        self._stopped = False
        self._pending_inputs = 0
        self.engine = engine
        self.engine.event_loop = self

        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self.event_queue: Optional[asyncio.Queue] = None
        self.pending_beat_task: Optional[asyncio.Task] = None
        self.beat_plan_ready: Optional[asyncio.Event] = None
        self.beat_done_event: Optional[asyncio.Event] = None
        
        # 事件监听器
        self._listeners: Dict[str, List[Callable[..., None]]] = {}

    def on(self, event_name: str):
        """注册事件监听器（支持装饰器语法）"""
        def decorator(handler: Callable[..., None]):
            if event_name not in self._listeners:
                self._listeners[event_name] = []
            self._listeners[event_name].append(handler)
            return handler
        return decorator

    def emit(self, event_name: str, *args, **kwargs):
        """触发事件"""
        if event_name in self._listeners:
            for handler in self._listeners[event_name]:
                try:
                    handler(*args, **kwargs)
                except Exception as e:
                    self.engine.logger.error(f"事件处理错误: {e}", module="event", exception=e)

    def notify_beat_done(self):
        if self._loop and self.beat_done_event:
            self._loop.call_soon_threadsafe(self.beat_done_event.set)

    def submit_input(self, content=None, cursor=None):
        if self.event_queue is None or self.engine.game_ended:
            return
        revision = self.engine.invalidate_plan()
        self._pending_inputs += 1
        if self.pending_beat_task and not self.pending_beat_task.done():
            self.pending_beat_task.cancel()
        self.event_queue.put_nowait({
            "type": "player_silence" if content is None else "player_input",
            "content": content, "revision": revision, "cursor": cursor,
        })

    def submit_move(self, location_id, callback, cursor=None):
        if self.event_queue is None or self.engine.game_ended:
            return
        revision = self.engine.invalidate_plan()
        self._pending_inputs += 1
        if self.pending_beat_task and not self.pending_beat_task.done():
            self.pending_beat_task.cancel()
        self.event_queue.put_nowait({"type": "move_location", "location_id": location_id,
                                    "callback": callback, "revision": revision, "cursor": cursor})

    def submit_control(self, callback, *, rollback=False):
        # Serialize edits with the worker that handles player input. A rollback
        # also invalidates queued and in-flight dialogue from the abandoned turn.
        if rollback:
            self.engine.invalidate_plan()
            if self.pending_beat_task:
                self.pending_beat_task.cancel()
        self.event_queue.put_nowait({"type": "control", "callback": callback})

    def stop(self):
        self._stopped = True
        self.engine.game_ended = True
        self.engine.invalidate_plan()
        if self.pending_beat_task:
            self.pending_beat_task.cancel()
        for task in self._tasks:
            task.cancel()

    async def start(self):
        self._loop = asyncio.get_running_loop()
        self.event_queue = asyncio.Queue()
        self.beat_plan_ready = asyncio.Event()
        self.beat_done_event = asyncio.Event()

        self.engine._loop = self._loop

        # 从 scenario_config 初始化 output.py 标签映射
        config = getattr(self.engine.container, '_scenario_config', None)
        init_labels(config)

        self.engine.logger.info("FacadeRemake 原型启动", module="game")
        game_banner(config)

        self.engine._trigger_initial_storylet()

        coroutines = [self._narrative_push_loop(), self._event_consumer()]
        if self.console_input:
            coroutines.append(self._player_input_loop())
        self._tasks = [asyncio.create_task(coro) for coro in coroutines]
        try:
            await asyncio.gather(*self._tasks)
        finally:
            self.stop()

    def run(self):
        asyncio.run(self.start())

    async def _player_input_loop(self):
        while not self.engine.game_ended:
            try:
                player_input = await self._loop.run_in_executor(
                    None, player_input_prompt
                )

                if not player_input:
                    if self.engine._player_turn_active:
                        self.submit_input()
                        await asyncio.sleep(0.5)
                    elif self.engine.current_beat_plan and self.engine.beat_index < len(self.engine.current_beat_plan):
                        await self.event_queue.put({"type": "auto_beat", "token": (self.engine._plan_revision, self.engine.beat_index)})
                    continue

                if player_input.lower() == "quit":
                    game_over()
                    self.engine.game_ended = True
                    if self.pending_beat_task and not self.pending_beat_task.done():
                        self.pending_beat_task.cancel()
                    return

                if player_input.lower() == "status":
                    self.engine._show_status()
                    continue

                self.submit_input(player_input)

            except (KeyboardInterrupt, EOFError):
                game_interrupted()
                self.engine.game_ended = True
                if self.pending_beat_task and not self.pending_beat_task.done():
                    self.pending_beat_task.cancel()
                return

    async def _narrative_push_loop(self):
        while not self._stopped and (not self.console_input or not self.engine.game_ended):
            if self.engine.game_ended:
                await asyncio.sleep(0.25)
                continue
            try:
                if self._pending_inputs or not self.engine.current_beat_plan or self.engine.beat_index >= len(self.engine.current_beat_plan):
                    await asyncio.sleep(0.5)
                    continue

                current_beat = self.engine.current_beat_plan[self.engine.beat_index]
                turn_revision = self.engine._plan_revision

                if current_beat.get("speaker") == "player_turn":
                    self.engine.beat_index += 1
                    self.engine._player_turn_active = True
                    waiting_for_player()
                    self.emit("waiting_for_player")
                    self.emit("narrator_text", "（等待你说话……）")
                    try:
                        await asyncio.wait_for(
                            self._wait_for_player_during_turn(turn_revision),
                            timeout=PLAYER_TURN_TIMEOUT
                        )
                    except asyncio.TimeoutError:
                        if not self.engine._player_turn_active or turn_revision != self.engine._plan_revision:
                            continue
                        nudge_speaker = self.engine._pick_nudge_speaker()
                        display_name = {"trip": "Trip", "grace": "Grace"}.get(nudge_speaker, nudge_speaker)
                        nudge_message(display_name)
                        # 记录对话历史 + 前端 ChatLog 提示
                        nudge_text = f"（{display_name} 似乎等得不耐烦了...）"
                        self.engine.state_manager.append_conversation_history(nudge_text)
                        self.emit("narrator_text", nudge_text)
                        try:
                            await asyncio.wait_for(
                                self._wait_for_player_during_turn(turn_revision),
                                timeout=30.0
                            )
                        except asyncio.TimeoutError:
                            self.engine.logger.debug("玩家长时间未输入，视为保持沉默", module="narrative")
                            if self.engine._player_turn_active and turn_revision == self.engine._plan_revision:
                                self.emit("narrator_text", "（你选择了沉默……）")
                                self.submit_input()
                        except asyncio.CancelledError:
                            pass
                    if turn_revision == self.engine._plan_revision:
                        self.engine._player_turn_active = False
                    continue

                if current_beat.get("speaker") == "narrator":
                    content = current_beat.get("content", "")
                    narrator_text(content)
                    self.engine.beat_index += 1
                    continue

                urgency = current_beat.get("urgency", "medium")

                speaker = current_beat.get("speaker", "trip")
                display_name = {"trip": "Trip", "grace": "Grace"}.get(speaker, speaker)
                character_speaking_hint(display_name)

                # Each queued beat has its own completion signal. A stale beat must
                # never release the waiter for a newer beat.
                done = self._loop.create_future()
                await self.event_queue.put({"type": "auto_beat", "done": done,
                                            "token": (self.engine._plan_revision, self.engine.beat_index)})
                try:
                    self.pending_beat_task = done
                    await done
                except asyncio.CancelledError:
                    continue

                delay = calc_reading_delay(self.engine.last_beat_char_count, urgency)
                if self.engine.debug_mode:
                    reading_delay_info(self.engine.last_beat_char_count, delay)
                try:
                    self.pending_beat_task = asyncio.create_task(asyncio.sleep(delay))
                    await self.pending_beat_task
                except asyncio.CancelledError:
                    continue

            except asyncio.CancelledError:
                return
            except Exception as e:
                self.engine.logger.error(f"叙事推进错误: {e}", module="narrative", exception=e)
                await asyncio.sleep(1)

    async def _wait_for_player_during_turn(self, revision):
        while self.engine._player_turn_active and not self.engine.game_ended and revision == self.engine._plan_revision:
            await asyncio.sleep(0.3)

    async def _event_consumer(self):
        while not self._stopped and (not self.console_input or not self.engine.game_ended):
            event = await self.event_queue.get()
            try:
                if event["type"] == "control":
                    event["callback"]()
                    continue
                if self.engine.game_ended:
                    continue
                if event["type"] == "move_location":
                    error = self.engine.location_manager.player_move_error(event["location_id"])
                    if error:
                        self.emit("error", error)
                        continue
                if event.get("cursor") is not None:
                    self.emit("before_input", event["cursor"])
                if event["type"] == "player_input":
                    await self._loop.run_in_executor(None, self.engine.handle_player_input, event["content"], event["revision"])
                elif event["type"] == "player_silence":
                    await self._loop.run_in_executor(None, self.engine.handle_player_silence, event["revision"])
                elif event["type"] == "auto_beat":
                    await self.engine.handle_auto_beat(event["token"])
                elif event["type"] == "move_location":
                    await self._loop.run_in_executor(None, event["callback"], event["location_id"], event["revision"])
            except Exception as e:
                self.engine.logger.error(f"事件消费错误: {e}", module="event", exception=e)
                self.emit("error", "处理失败，请重试。")
            finally:
                if event["type"] in ("player_input", "player_silence", "move_location"):
                    self._pending_inputs -= 1
                    self.emit("state_change", {})
                done = event.get("done")
                if done is not None and not done.done():
                    done.set_result(None)
                self.event_queue.task_done()
