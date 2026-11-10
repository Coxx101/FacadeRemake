"""WebSocket adapter tests (uses installed backend dependencies, no API calls)."""
import asyncio
import unittest
from unittest.mock import AsyncMock, Mock
from ws_server import GameSession
from test_p0_input_flow import engine_fixture, until


class WebSocketAdapterTests(unittest.IsolatedAsyncioTestCase):
    async def test_input_and_silence_use_queue_and_send_completed_state(self):
        ws = Mock()
        ws.send_json = AsyncMock()
        session = GameSession(ws)
        session.engine, _, _ = engine_fixture()
        session._init_event_loop()
        loop = session.event_loop
        loop._loop = asyncio.get_running_loop()
        loop.event_queue = asyncio.Queue()
        consumer = asyncio.create_task(loop._event_consumer())
        try:
            session.handle_player_input('hello')
            session.handle_player_silence()
            await asyncio.wait_for(loop.event_queue.join(), 3)
            await until(lambda: ws.send_json.await_count > 0)
            await asyncio.sleep(0.02)
            messages = [call.args[0] for call in ws.send_json.call_args_list]
            states = [msg for msg in messages if msg['type'] == 'state_update']
            self.assertEqual([msg['turn'] for msg in states], [1, 2])
            self.assertIn('玩家: 保持沉默', session.engine.state_manager.get_conversation_history())
        finally:
            loop.stop()
            consumer.cancel()
            await asyncio.gather(consumer, return_exceptions=True)

    async def test_disconnected_send_is_contained(self):
        from fastapi import WebSocketDisconnect
        ws = Mock()
        ws.send_json = AsyncMock(side_effect=WebSocketDisconnect())
        session = GameSession(ws)
        session.send_message({'type': 'chat', 'speech': 'late'})
        await until(lambda: not session._ws_ready)
        session.send_message({'type': 'chat', 'speech': 'later'})
        await asyncio.sleep(0.02)
        self.assertEqual(ws.send_json.await_count, 1)
