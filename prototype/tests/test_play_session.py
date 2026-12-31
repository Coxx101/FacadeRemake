"""Offline regression coverage for the Play panels and server-owned rollback."""
import json
import os
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient

from ws_server import app
from agents.director import DirectorAgent
from facade_remake.engine.dinner import Dinner, Line, Exchange
from facade_remake.engine.play_session import debug_reply
from facade_remake.core.game_log_writer import GameLogWriter

SCENE = json.loads((Path(__file__).parents[1] / 'facade_remake/data/dinner_party_template.json')
                   .read_text(encoding='utf-8'))


class PlaySessionTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.game = Dinner(Mock())
        self.ws = AsyncMock()
        self.line = Line(speaker='grace', text='来了。', face='happy', listener='neutral',
                         walk_to='kitchen')

    async def test_move_then_undo_dialogue_then_undo_move(self):
        game = self.game
        await game.move(self.ws, 'kitchen', 2)
        self.assertEqual(game.turn, 1)
        self.assertEqual(game.cast.world_state.get_player_location(), 'kitchen')
        await game.move(self.ws, 'balcony', 3)
        self.assertEqual(self.ws.send_json.call_args.args[0]['type'], 'error')
        self.assertEqual(game.turn, 1)
        self.assertEqual(game.undo.save(3)['depth'], 2)
        reply = Exchange(lines=[self.line], complete=True)
        game.generate = AsyncMock(return_value=reply)
        await game.respond(self.ws, None, None, '来厨房吧。')
        self.assertEqual(game.turn, 2)
        self.assertEqual(game.cast.location_manager.get_entity_location('grace'), 'kitchen')
        self.assertEqual(game.scene.id, 'sl_drinks_chat')
        self.assertEqual(len(game.log.to_dict_list()), 2)
        self.assertEqual(game.undo.restore(), {'type': 'restored', 'cursor': 3, 'depth': 1})
        self.assertEqual(game.cast.location_manager.get_entity_location('grace'), 'living_room')
        self.assertEqual(game.cast.world_state.get_entity_position('grace'), 'living_room')
        self.assertEqual(game.scene.id, 'sl_welcome')
        self.assertEqual(game.turn, 1)
        self.assertFalse(game.cast.world_state.get_flag('arrived'))
        self.assertEqual(len(game.log.to_dict_list()), 1)
        self.assertEqual(game.undo.restore()['cursor'], 2)
        self.assertEqual(game.turn, 0)
        self.assertEqual(game.cast.location_manager.get_player_location(), 'living_room')
        self.assertEqual(game.history, [])
        self.assertEqual(game.expressions, {})
        self.assertEqual(game.undo.restore()['type'], 'error')

    def test_rewind_ending_and_choose_again(self):
        reply = Exchange(lines=[self.line], complete=True, decision='yes')
        for _ in range(6):
            self.game.advance(reply, False)
        self.game.undo.save(10)
        self.game.advance(reply, False)
        self.assertEqual(self.game.stages.current_landmark_id, 'lm_5a_reconcile')
        self.game.undo.restore()
        self.assertFalse(self.game.stages.get_current().is_ending)
        self.game.advance(reply.model_copy(update={'decision': 'no'}), False)
        self.assertEqual(self.game.stages.current_landmark_id, 'lm_5b_breakup')

    async def test_debug_frames_and_single_field_validation(self):
        world = self.game.cast.world_state
        schema = SCENE['world_state_definition']
        change = dict(group='qualities', key='tension', value=4)
        self.assertEqual(debug_reply(world, schema, change)['type'], 'debug_state')
        for invalid in [dict(key='other'), dict(value=True), dict(value=6), dict(group='flags')]:
            self.assertEqual(debug_reply(world, schema, {**change, **invalid})['type'], 'error')
        self.assertEqual(world.get_quality('tension'), 4)
        self.game.debug_ws = self.ws
        client = Mock()
        content = Exchange(lines=[self.line], complete=False).model_dump_json()
        client.chat.completions.create = AsyncMock(return_value=SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=content))]))
        await self.game.respond(self.ws, client, 'offline-model', '过来')
        frames = [call.args[0] for call in self.ws.send_json.call_args_list]
        self.assertEqual([m['event'] for m in frames if m['type'] == 'llm_debug'],
                         ['llm_request', 'llm_response'])
        events = [m for m in frames if m['type'] == 'pipeline_event']
        self.assertEqual([(m['step'], m['turn']) for m in events], [('move', 1), ('dialogue', 1)])
        self.assertEqual(world.get_quality('tension'), 4)


class StandardProtocolTests(unittest.TestCase):
    def test_move_log_and_server_undo(self):
        scene = {**SCENE, 'location_library': [
            dict(id='living_room', label='客厅', adjacent=['kitchen']),
            dict(id='kitchen', label='厨房', adjacent=['living_room']),
        ]}
        with (
            patch.dict(os.environ, {'LLM_API_KEY': 'fake', 'LLM_PROVIDER': 'openai'}),
            patch('openai.OpenAI'), patch('openai.AsyncOpenAI'),
            patch.object(DirectorAgent, 'generate_beat_plan', return_value=[{'speaker': 'player_turn'}]),
            patch.object(GameLogWriter, '_llm_generate_summary', return_value='完成'),
            TestClient(app) as client, client.websocket_connect('/ws/play') as ws,
        ):
            def receive(kind, **match):
                for _ in range(30):
                    msg = ws.receive_json()
                    self.assertNotEqual(msg['type'], 'error', msg)
                    if msg['type'] == kind and all(msg.get(k) == v for k, v in match.items()):
                        return msg
                self.fail(f'Missing {kind}')

            receive('ready')
            ws.send_json(dict(type='init_scene', data=scene))
            receive('state_update', current_storylet_id='sl_welcome')
            ws.send_json(dict(type='debug_worldstate', data=dict(group='qualities', key='tension', value=4)))
            receive('debug_state')
            for _ in range(2):
                ws.send_json(dict(type='move_location', location_id='kitchen', cursor=1))
                receive('undo_depth', depth=1)
                entries = receive('game_log')['entries']
                self.assertEqual([e['storylet_id'] for e in entries], ['', 'sl_welcome'])
                receive('location_update', player_location='kitchen')
                state = receive('state_update', turn=1)
                self.assertEqual(state['world_state']['qualities']['tension'], 4)
                ws.send_json(dict(type='rollback'))
                state = receive('state_update', turn=0)
                self.assertEqual(state['current_storylet_id'], 'sl_welcome')
                self.assertFalse(state['world_state']['flags']['arrived'])
                receive('location_info', player_location='living_room')
                self.assertEqual(len(receive('game_log')['entries']), 1)
                receive('restored', cursor=1, depth=0)
