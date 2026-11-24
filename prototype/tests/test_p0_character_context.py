"""P0-2: inspect the actual prompt received by a recording LLM."""
import json
import unittest
from copy import deepcopy
from types import SimpleNamespace as NS
from unittest.mock import Mock
from test_p0_input_flow import engine_fixture
from facade_remake.agents.character_agent import CharacterAgent
from facade_remake.core.di_container import DIContainer
from facade_remake.core.location_manager import LocationManager


class CharacterContextTests(unittest.TestCase):
    def setUp(self):
        self.llm = Mock()
        self.llm.chat_completion.return_value = json.dumps(dict(thought='thinking', dialogue='hello', action='say[]'))
        self.definition = {
            'qualities': [{'key': 'anxiety', 'visible_to': ['grace']}],
            'flags': [{'key': 'public_event', 'visible_to': ['*']}],
            'relationships': [{'key': 'grace_player', 'visible_to': ['grace']}],
        }
        self.agent = CharacterAgent(self.llm, 'grace', {'secret_knowledge': ['OWN_SECRET']}, state_definition=self.definition)
        self.world = dict(qualities=dict(tension=2, grace_comfort=3, trip_comfort=9, anxiety=4),
                          flags=dict(public_event=True, trip_private='OTHER_SECRET'),
                          relationships=dict(grace_player=7, trip_player=99),
                          entity_positions=dict(grace='living', player='living', trip='kitchen'))

    def generate(self, **kwargs):
        result = self.agent.generate_response('question', {'narrative_goal': 'GLOBAL_SECRET'}, self.world, **kwargs)
        return result, self.llm.chat_completion.call_args.args[0][0]['content']

    def test_dynamic_state_director_and_history_reach_llm(self):
        _, prompt = self.generate(director_instruction='保持克制', conversation_history=['玩家: hello'], forbidden_topics=['Vince'])
        for text in ['"tension": 2', '"grace_comfort": 3', '"grace_player": 7', '"anxiety": 4', '保持克制', '玩家: hello', 'Vince', 'OWN_SECRET']:
            self.assertIn(text, prompt)
        for text in ['trip_comfort', 'OTHER_SECRET', 'trip_private', 'trip_player', 'GLOBAL_SECRET', '"trip": "kitchen"']:
            self.assertNotIn(text, prompt)

    def test_next_response_uses_updated_values_without_mutating_world(self):
        before = deepcopy(self.world)
        self.generate()
        self.assertEqual(before, self.world)
        self.world['qualities']['tension'] = 5
        self.world['relationships']['grace_player'] = -2
        _, prompt = self.generate()
        self.assertIn('"tension": 5', prompt)
        self.assertIn('"grace_player": -2', prompt)
        self.assertNotIn('"grace_player": 7', prompt)

    def test_visibility_explicit_deny_and_unknown_location(self):
        self.agent._state_definition['qualities'].append({'key': 'tension', 'visible_to': []})
        self.world['entity_positions'].pop('grace')
        _, prompt = self.generate()
        self.assertNotIn('"tension"', prompt)
        self.assertIn('"entity_positions": {}', prompt)

    def test_private_state_differs_between_roles(self):
        other = CharacterAgent(self.llm, 'trip', {'secret_knowledge': ['TRIP_ONLY']}, state_definition=self.definition)
        other.generate_response('', {}, self.world)
        prompt = self.llm.chat_completion.call_args.args[0][0]['content']
        self.assertIn('TRIP_ONLY', prompt)
        self.assertIn('"trip_comfort": 9', prompt)
        self.assertNotIn('OWN_SECRET', prompt)
        self.assertNotIn('grace_player', prompt)
        self.assertNotIn('"anxiety"', prompt)

    def test_forbidden_literal_retried_then_suppressed(self):
        self.llm.chat_completion.return_value = json.dumps(dict(thought='', dialogue='VINCE did it', action=''))
        result, _ = self.generate(forbidden_topics=['vince'])
        self.assertEqual(self.llm.chat_completion.call_count, 4)
        self.assertEqual(result['dialogue'], '')
        self.assertEqual(result['actions'], 'pause[]')

    def test_forbidden_topics_are_not_regex_and_do_not_persist(self):
        self.llm.chat_completion.return_value = json.dumps(dict(dialogue='a.b', thought='', action=''))
        result, _ = self.generate(forbidden_topics=['a.b'])
        self.assertEqual(result['dialogue'], '')
        result, prompt = self.generate()
        self.assertEqual(result['dialogue'], 'a.b')
        self.assertNotIn('当前阶段禁止公开的话题', prompt)

    def test_safe_retry_keeps_full_context(self):
        self.llm.chat_completion.side_effect = [json.dumps(dict(dialogue='secret', action='', thought='')), json.dumps(dict(dialogue='hello', action='', thought=''))]
        result, prompt = self.generate(director_instruction='克制', forbidden_topics=['secret'])
        self.assertEqual(result['dialogue'], 'hello')
        self.assertIn('克制', prompt)
        self.assertIn('"tension": 2', prompt)

    def test_legacy_config_and_metadata_initialization(self):
        container = DIContainer(scenario_config=NS(world_state_schema={
            'qualities': ['tension', {'key': 'anxiety', 'initial': 3, 'visible_to': ['grace']}],
            'flags': ['arrived'], 'relationships': [{'key': 'grace_player', 'initial': 2}]}))
        container.init_world_state()
        self.assertEqual(container.world_state.get_quality('anxiety'), 3)
        self.assertEqual(container.world_state.get_relationship('grace_player'), 2)

    def test_web_scene_passes_visibility_definition(self):
        container = DIContainer()
        container._llm_client = self.llm
        container.init_from_scene_data({'characters': [{'id': 'grace'}],
                                        'world_state_definition': self.definition})
        agent = container.get_character_agent('grace')
        self.assertEqual(agent._perceive_world_state(self.world)['relationships'], {'grace_player': 7})


class EngineContextTests(unittest.IsolatedAsyncioTestCase):
    async def test_runtime_location_and_actor_instruction(self):
        engine, loop, agent = engine_fixture()
        engine.current_storylet.content = {'tone': 'tense', 'director_note': 'HIDDEN_NOTE',
            'narrative_goal': 'OTHER_SECRET', 'character_instructions': {'grace': '保持克制', 'trip': 'TRIP_ONLY'}}
        locations = LocationManager()
        locations.load_from_dicts([dict(id='kitchen'), dict(id='living')])
        locations.set_entity_location('grace', 'kitchen')
        locations.set_player_location('living')
        engine.location_manager = locations
        engine.world_state.set_entity_position('grace', 'old')
        engine.landmark_manager.get_current.return_value = NS(get_forbidden_reveals=lambda: ['vince'])
        engine.handle_auto_beat()
        args, kwargs = agent.generate_response.call_args
        self.assertEqual(args[2]['entity_positions']['grace'], 'kitchen')
        self.assertEqual(kwargs['forbidden_topics'], ['vince'])
        self.assertIn('保持克制', kwargs['director_instruction'])
        self.assertNotIn('OTHER_SECRET', str(args) + str(kwargs))
        self.assertNotIn('HIDDEN_NOTE', str(args) + str(kwargs))
        self.assertNotIn('TRIP_ONLY', str(args) + str(kwargs))
        self.assertEqual(engine.world_state.get_entity_position('grace'), 'old')
        loop.stop()
