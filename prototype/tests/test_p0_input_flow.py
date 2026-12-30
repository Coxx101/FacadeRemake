"""P0-1 regression tests: no credentials, network or third-party test runner."""
import asyncio
import threading
import unittest
from types import SimpleNamespace as NS
from unittest.mock import Mock, AsyncMock

from facade_remake.engine.game_engine import GameEngine
from facade_remake.engine.event_loop import GameEventLoop
from facade_remake.agents.director import DirectorAgent
from facade_remake.agents.input_parser import InputAnalysisResult
from facade_remake.agents.llm_client import LLMClient
from facade_remake.core.state_manager import StateManager
from facade_remake.core.world_state import WorldState
from facade_remake.core.narrative_orchestrator import NarrativeResult, NarrativeEventType


def plan(intent='reply'):
    return [dict(speaker='grace', intent=intent, addressee='player'),
            dict(speaker='player_turn', intent='wait')]


def engine_fixture():
    e = GameEngine.__new__(GameEngine)
    e._plan_lock = threading.RLock()
    e._plan_revision = 0
    e._latest_player_input = ''
    e._player_turn_active = False
    e._loop = asyncio.get_running_loop()
    e.debug_mode = False
    e.game_ended = False
    e.current_turn = e.storylet_turn_count = e.beat_index = 0
    e.last_beat_char_count = 0
    e.current_storylet = NS(id='old', title='Old', content={}, narrative_goal='old goal')
    e.current_beat_plan = plan('obsolete')
    e.world_state = WorldState()
    e.state_manager = StateManager(e.world_state)
    e.location_manager = None
    from facade_remake.engine.output_parser import OutputParser
    from facade_remake.data.builtin_scenarios.dinner_party import DINNER_PARTY_SCENARIO
    e.container = NS(output_parser=OutputParser(DINNER_PARTY_SCENARIO))
    e.logger = Mock()
    e.game_log_writer = Mock()
    e.game_log_writer.to_dict_list.return_value = []
    e._director = Mock()
    e._director.generate_beat_plan.return_value = plan()
    e._input_parser = Mock()
    e._input_parser.analyze_full.return_value = InputAnalysisResult(valid=True, gate2_opened=True)
    e.landmark_manager = Mock()
    e.landmark_manager.get_current.return_value = None
    e.storylet_manager = Mock()
    e.storylet_manager.check_timeout.return_value = False
    agent = Mock(generate_response=AsyncMock())
    agent.generate_response.return_value = dict(dialogue='reply', thought='', actions='')
    e._character_agents = {'grace': agent}
    loop = GameEventLoop(e, console_input=False)
    loop._loop = e._loop
    loop.event_queue = asyncio.Queue()
    loop.beat_done_event = asyncio.Event()
    return e, loop, agent


async def until(predicate):
    async def poll():
        while not predicate():
            await asyncio.sleep(0.005)
    await asyncio.wait_for(poll(), 3)


class InputFlowTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.e, self.loop, self.agent = engine_fixture()
        self.events = []
        self.loop.on('character_speaking')(lambda *args: self.events.append(args))
        self.consumer = asyncio.create_task(self.loop._event_consumer())

    async def asyncTearDown(self):
        self.loop.stop()
        self.consumer.cancel()
        await asyncio.gather(self.consumer, return_exceptions=True)

    async def submit(self, text):
        self.loop.submit_input(text)
        await asyncio.wait_for(self.loop.event_queue.join(), 3)
        await until(lambda: bool(self.e.current_beat_plan))

    async def test_on_goal_replans_and_passes_input_to_character(self):
        old = self.e.current_storylet
        await self.submit('Why did you hide it?')
        self.assertIs(self.e.current_storylet, old)
        self.assertEqual(self.e.current_beat_plan[0]['intent'], 'reply')
        self.assertIn('玩家: Why did you hide it?', self.e.director.generate_beat_plan.call_args.args[2])
        await self.e.handle_auto_beat()
        self.assertEqual(self.agent.generate_response.call_args.args[0], 'Why did you hide it?')
        self.assertEqual(len(self.events), 1)

    async def test_storylet_switch_uses_new_goal(self):
        new = NS(id='new', title='New', content={}, narrative_goal='new goal')
        self.e.storylet_manager.get.return_value = new
        self.e.storylet_manager.force_complete.return_value = NarrativeResult(
            NarrativeEventType.STORYLET_SWITCH, new_storylet_id='new')
        self.e.input_parser.analyze_full.return_value = InputAnalysisResult(
            valid=True, gate3_opened=True, should_apply_goal_effects=True)
        await self.submit('Reveal')
        self.assertIs(self.e.current_storylet, new)
        self.assertEqual(self.e.director.generate_beat_plan.call_args.args[0]['narrative_goal'], 'new goal')

    async def test_consecutive_inputs_keep_history_and_only_plan_latest(self):
        self.loop.submit_input('first')
        self.loop.submit_input('second')
        await self.loop.event_queue.join()
        await until(lambda: bool(self.e.current_beat_plan))
        self.assertEqual(self.e.current_turn, 2)
        self.e.director.generate_beat_plan.assert_called_once()
        self.assertEqual(self.e.director.generate_beat_plan.call_args.args[2], ['玩家: first', '玩家: second'])

    async def test_old_plan_finishing_last_cannot_overwrite_new(self):
        started, release = threading.Event(), threading.Event()
        def generate(*args):
            if not args[2]:
                started.set()
                release.wait(3)
                return plan('stale')
            return plan('fresh')
        self.e.director.generate_beat_plan.side_effect = generate
        self.e._request_beat_plan()
        await until(started.is_set)
        try:
            await self.submit('new input')
        finally:
            release.set()
        await asyncio.sleep(0.05)
        self.assertEqual(self.e.current_beat_plan[0]['intent'], 'fresh')

    async def test_interrupt_inflight_character_discards_output_and_duplicate_event(self):
        started, release = asyncio.Event(), asyncio.Event()
        async def response(*args, **kwargs):
            started.set()
            await asyncio.wait_for(release.wait(), 3)
            return dict(dialogue='obsolete line', thought='', actions='')
        self.agent.generate_response.side_effect = response
        token = (self.e._plan_revision, 0)
        await self.loop.event_queue.put(dict(type='auto_beat', token=token))
        await until(started.is_set)
        self.loop.submit_input('interrupt')
        await self.loop.event_queue.put(dict(type='auto_beat', token=token))
        release.set()
        await self.loop.event_queue.join()
        await until(lambda: bool(self.e.current_beat_plan))
        self.assertEqual(self.events, [])
        self.assertEqual(self.e.state_manager.get_conversation_history(), ['玩家: interrupt'])
        self.assertEqual(self.e.beat_index, 0)
        self.agent.generate_response.side_effect = None
        new_token = (self.e._plan_revision, 0)
        for _ in range(2):
            await self.loop.event_queue.put(dict(type='auto_beat', token=new_token))
        await self.loop.event_queue.join()
        self.assertEqual(len(self.events), 1)

    async def test_silence_replans_and_push_loop_resumes(self):
        await self.submit(None)
        push = asyncio.create_task(self.loop._narrative_push_loop())
        try:
            await until(lambda: bool(self.events))
            self.assertIn('玩家: 保持沉默', self.e.state_manager.get_conversation_history())
        finally:
            self.loop.stop()
            push.cancel()
            await asyncio.gather(push, return_exceptions=True)

    async def test_silence_timeout_syncs_storylet(self):
        self.e.storylet_manager.check_timeout.return_value = True
        self.e.storylet_manager.get.return_value = NS(id='new', title='New', content={}, narrative_goal='after timeout')
        self.e.storylet_manager.force_complete.return_value = NarrativeResult(
            NarrativeEventType.STORYLET_SWITCH, new_storylet_id='new')
        await self.submit(None)
        self.assertEqual(self.e.director.generate_beat_plan.call_args.args[0]['narrative_goal'], 'after timeout')

    async def test_plan_failure_reports_error_and_next_input_recovers(self):
        errors = []
        self.loop.on('error')(errors.append)
        self.e.director.generate_beat_plan.side_effect = RuntimeError('offline')
        self.loop.submit_input('question')
        await self.loop.event_queue.join()
        await until(lambda: bool(errors))
        self.assertEqual(self.e.current_beat_plan, [])
        self.e.logger.record_beat_plan_generation.assert_not_called()
        self.e.director.generate_beat_plan.side_effect = None
        await self.submit('retry')
        self.assertTrue(self.e.current_beat_plan)

    async def test_empty_plan_is_failure(self):
        errors = []
        self.loop.on('error')(errors.append)
        self.e.director.generate_beat_plan.return_value = []
        self.loop.submit_input('question')
        await self.loop.event_queue.join()
        await until(lambda: bool(errors))
        self.e.logger.record_beat_plan_generation.assert_not_called()

    async def test_automatic_silence_timeout_resumes(self):
        self.e.current_beat_plan = [dict(speaker='player_turn', intent='wait')]
        self.loop._wait_for_player_during_turn = AsyncMock(side_effect=asyncio.TimeoutError)
        push = asyncio.create_task(self.loop._narrative_push_loop())
        try:
            await until(lambda: bool(self.events))
            self.assertEqual(self.e.current_turn, 1)
            self.assertIn('玩家: 保持沉默', self.e.state_manager.get_conversation_history())
        finally:
            self.loop.stop()
            push.cancel()
            await asyncio.gather(push, return_exceptions=True)

    async def test_state_update_emitted_after_input_processing(self):
        turns = []
        self.loop.on('state_change')(lambda _: turns.append(self.e.current_turn))
        await self.submit('question')
        self.assertEqual(turns, [1])

    async def test_stop_discards_late_plan(self):
        started, release = threading.Event(), threading.Event()
        def generate(*args):
            started.set()
            release.wait(3)
            return plan('late')
        self.e.director.generate_beat_plan.side_effect = generate
        self.e._request_beat_plan()
        await until(started.is_set)
        self.loop.stop()
        release.set()
        await asyncio.sleep(0.05)
        self.assertEqual(self.e.current_beat_plan, [])

    async def test_rejected_input_does_not_enter_history_or_advance_turn(self):
        self.e.input_parser.analyze_full.return_value = InputAnalysisResult(valid=False, severity='hard')
        await self.submit('invalid')
        self.assertEqual(self.e.current_turn, 0)
        self.assertEqual(self.e.state_manager.get_conversation_history(), [])


class DirectorFailureTests(unittest.TestCase):
    def test_api_failure_is_not_default_success(self):
        client = LLMClient.__new__(LLMClient)
        client.model = 'mock'
        client.debug = False
        client.on_debug = None
        client.client = Mock()
        client.client.chat.completions.create.side_effect = TimeoutError('timeout')
        with self.assertRaises(RuntimeError):
            DirectorAgent(client).generate_beat_plan({}, {}, [])

    def test_malformed_json_exhausts_bounded_retries(self):
        client = Mock()
        client.chat_completion.return_value = 'not json'
        self.assertEqual(DirectorAgent(client).generate_beat_plan({}, {}, []), [])
        self.assertEqual(client.chat_completion.call_count, 3)


if __name__ == '__main__':
    unittest.main()
