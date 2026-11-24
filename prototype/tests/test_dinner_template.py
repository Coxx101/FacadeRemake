"""Replay the shipped template using the real selector/orchestrator, without LLM calls."""
import contextlib
import io
import json
import sys
from pathlib import Path
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).parents[1] / 'facade_remake'))

from facade_remake.core.landmark import LandmarkManager
from facade_remake.core.storylet import StoryletManager
from facade_remake.core.world_state import WorldState
from facade_remake.core.state_manager import StateManager
from facade_remake.core.narrative_orchestrator import NarrativeOrchestrator
from facade_remake.agents.story_selector import StorySelector
from facade_remake.agents.input_parser import InputParser
from facade_remake.data.builtin_scenarios.dinner_party import DINNER_PARTY_SCENARIO


TEMPLATE = json.loads((Path(__file__).parents[1] / 'facade_remake/data/dinner_party_template.json').read_text(encoding='utf-8'))


class DinnerTemplateTests(unittest.TestCase):
    def setUp(self):
        self.output = contextlib.redirect_stdout(io.StringIO())
        self.output.__enter__()
        self.addCleanup(self.output.__exit__, None, None, None)
        self.world = WorldState(
            flags={f['key']: f['initial'] for f in TEMPLATE['world_state_definition']['flags']},
            qualities={q['key']: q['initial'] for q in TEMPLATE['world_state_definition']['qualities']},
        )
        self.state = StateManager(self.world)
        self.stories = StoryletManager()
        self.stories.load_from_dicts(TEMPLATE['storylets'])
        self.stages = LandmarkManager()
        self.stages.load_from_dicts(TEMPLATE['landmarks'])
        self.stages.set_current('lm_1_arrive')
        self.selector = StorySelector(self.stories, self.stages)
        self.flow = NarrativeOrchestrator(self.stages, self.stories, self.selector, Mock(), self.state)
        self.flow.bind()
        self.flow._current_storylet_id = self.selector.select(self.world, 0).id

    def advance(self, expected):
        self.assertEqual(self.flow._current_storylet_id, expected)
        scene = self.stories.get(expected)
        self.stories.force_complete(scene, self.state, turn=len(self.stories._completed_storylets) + 1)
        return scene

    def replay(self, mediated):
        self.assertIsNone(self.stages.check_progression_by_state(self.world))
        for sid in ['sl_welcome', 'sl_drinks_chat', 'sl_renovation_tension',
                    'sl_trip_affair_detail', 'sl_grace_vince_detail', 'sl_honest_moment']:
            self.advance(sid)
        self.assertEqual(self.stages.get_current().id, 'lm_4_resolve')
        self.assertFalse(self.world.get_flag('final_decision_made'))
        self.world.set_flag('player_mediated', mediated)
        self.assertIsNone(self.stages.check_progression_by_state(self.world))
        self.advance('sl_final_decision')
        self.assertEqual(self.stages.get_current().id, 'lm_5a_reconcile' if mediated else 'lm_5b_breakup')
        self.assertEqual(len(self.stories._completed_storylets), 7)
        self.assertEqual(self.world.get_quality('tension'), 3)

    def test_both_endings_are_reachable_without_skipping_scenes(self):
        self.replay(True)

    def test_silence_or_no_mediation_can_reach_other_ending(self):
        self.replay(False)

    def test_completion_effects_are_not_applied_twice_by_switch_callback(self):
        self.advance('sl_welcome')
        self.advance('sl_drinks_chat')
        self.advance('sl_renovation_tension')
        self.advance('sl_trip_affair_detail')
        self.advance('sl_grace_vince_detail')
        scene = self.advance('sl_honest_moment')
        self.assertEqual(self.world.get_quality('tension'), 3)
        self.stories.force_complete(scene, self.state, turn=99)
        self.assertEqual(self.world.get_quality('tension'), 3)

    def test_template_references_and_backend_use_same_data(self):
        self.assertEqual(DINNER_PARTY_SCENARIO.landmarks, TEMPLATE['landmarks'])
        self.assertEqual(DINNER_PARTY_SCENARIO.storylets, TEMPLATE['storylets'])
        keys = set(self.world.flags) | set(self.world.qualities)
        for stage in self.stages.landmarks.values():
            for edge in stage.transitions:
                self.assertIn(edge.target_id, self.stages.landmarks)
                self.assertTrue(edge.conditions, 'No obsolete unconditional fallback edges')
                for condition in edge.conditions:
                    self.assertIn(condition['key'], keys)
        for scene in self.stories.storylets.values():
            for item in scene.conditions + scene.effects:
                self.assertIn(item['key'], keys)

    def parser(self):
        parser = InputParser(Mock())
        parser.inject_dependencies(storylet_manager=self.stories)
        parser.validate_input = Mock(return_value={'valid': True})
        parser._is_input_in_narrative_goal = Mock(return_value=True)
        parser._assess_narrative_goal = Mock(return_value={'status': 'complete'})
        return parser

    def test_on_goal_reply_updates_only_authored_choice_flag(self):
        parser = self.parser()
        parser.llm_client.call_llm.return_value = '{"matched":[0]}'
        result = parser.analyze_full('我愿意帮你们好好谈', self.stages.get('lm_4_resolve'), self.stories.get('sl_final_decision'), [])
        self.assertTrue(result.should_apply_goal_effects)
        self.assertEqual(result.world_state_effects, [{'type': 'set_flag', 'key': 'player_mediated', 'value': True}])

    def test_silence_does_not_match_player_choice(self):
        parser = self.parser()
        result = parser.analyze_full('', self.stages.get('lm_4_resolve'), self.stories.get('sl_final_decision'), [])
        self.assertEqual(result.world_state_effects, [])
        parser.llm_client.call_llm.assert_not_called()

    def test_refusal_records_false_and_old_stages_have_no_implicit_triggers(self):
        parser = self.parser()
        parser.llm_client.call_llm.return_value = '{"matched":[1]}'
        result = parser.analyze_full('我不想参与', self.stages.get('lm_4_resolve'), self.stories.get('sl_final_decision'), [])
        self.assertIs(result.world_state_effects[0]['value'], False)
        self.assertEqual(parser._collect_conditions_for_landmark(self.stages.get('lm_1_arrive')), [])

    def test_conflicting_model_choices_do_not_write_state(self):
        parser = self.parser()
        parser.llm_client.call_llm.return_value = '{"matched":[0,1]}'
        result = parser.analyze_full('还没想好', self.stages.get('lm_4_resolve'), self.stories.get('sl_final_decision'), [])
        self.assertEqual(result.world_state_effects, [])

    def test_named_effects_preserve_types_and_legacy_operations(self):
        for effect in [
            {'type': 'set_flag', 'key': 'score_flag', 'value': 7},
            {'type': 'set_quality', 'key': 'tension', 'value': 2},
            {'type': 'increment_quality', 'key': 'tension', 'amount': .5},
            {'type': 'decrement_quality', 'key': 'tension', 'amount': 1},
            {'op': '+', 'key': 'tension', 'value': 1},
        ]:
            self.world.apply_effect(effect)
        self.assertEqual(self.world.get_flag('score_flag'), 7)
        self.assertNotIn('score_flag', self.world.qualities)
        self.assertEqual(self.world.get_quality('tension'), 2.5)


class PlayerChoiceEngineTests(unittest.IsolatedAsyncioTestCase):
    async def test_choice_is_recorded_without_premature_scene_switch(self):
        from test_p0_input_flow import engine_fixture
        from facade_remake.agents.input_parser import InputAnalysisResult
        for in_goal in (True, False):
            with self.subTest(in_goal=in_goal):
                engine, loop, _ = engine_fixture()
                orchestrator = Mock()
                engine.state_manager.bind_narrative_orchestrator(orchestrator)
                engine._input_parser.analyze_full.return_value = InputAnalysisResult(
                    valid=True, gate2_opened=True, is_in_narrative_goal=in_goal,
                    matched_ids=['choice:ending:player_mediated'],
                    world_state_effects=[{'type': 'set_flag', 'key': 'player_mediated', 'value': True}],
                )
                engine.handle_player_input('我愿意帮你们谈')
                self.assertTrue(engine.world_state.get_flag('player_mediated'))
                orchestrator.on_world_state_changed.assert_not_called()
                engine.storylet_manager.force_complete.assert_not_called()
                loop.stop()
