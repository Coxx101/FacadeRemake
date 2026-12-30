"""P0-3 parser/executor/engine tests, no live LLM."""
import asyncio
import unittest
from copy import deepcopy
from types import SimpleNamespace as NS
from unittest.mock import Mock, AsyncMock
from test_p0_input_flow import engine_fixture, until
from facade_remake.engine.output_parser import OutputParser, InvalidActionError
from facade_remake.engine.action_executor import ActionExecutor
from facade_remake.core.location_manager import LocationManager
from facade_remake.core.state_manager import StateManager
from facade_remake.core.di_container import DIContainer


def setup_world():
    cfg = NS(action_library=[NS(id=s) for s in ['walk_to','pick_up','put_down','give','pour','look_at','say','gesture','pause']],
        expression_library=[NS(id='happy')], prop_library=[NS(id='cup'), NS(id='table',can_pick_up=False)],
        location_library=[NS(id='living'), NS(id='kitchen'), NS(id='outside')], characters=[NS(id='grace'),NS(id='trip')])
    parser = OutputParser(cfg)
    locations = LocationManager()
    locations.load_from_dicts([dict(id='living', adjacent=['kitchen'], characters=['grace'],props=['cup']),
                               dict(id='kitchen',adjacent=['living']),dict(id='outside')])
    locations.register_character_ids(['grace','trip'])
    locations.set_player_location('living')
    positions = dict(grace='living',trip='living',cup='kitchen',table='living')
    locations.commit_entity_locations(positions)
    state = StateManager()
    state.world_state.entity_positions = {**positions,'player':'living'}
    return parser, locations, state


class ActionTests(unittest.TestCase):
    def setUp(self):
        self.parser,self.locations,self.state = setup_world()
        self.executor = ActionExecutor(self.parser,self.locations,self.state)

    def test_canonical_and_legacy_known_ids_are_parameters(self):
        for raw in ['walk_to[kitchen]pick_up[cup]happy','[grace][walk_to][kitchen][pick_up][cup][happy]']:
            result = self.parser.parse(raw,actor='grace')
            self.assertEqual(result.actions[0]['target'],'kitchen')
            self.assertEqual(result.actions[1]['prop'],'cup')
            self.assertEqual(result.world_state_effects,[])
            self.assertEqual(self.parser.serialize(result),'walk_to[kitchen]pick_up[cup]happy')

    def test_move_pickup_return_give(self):
        result = self.executor.execute('grace','walk_to[kitchen]pick_up[cup]walk_to[living]give[cup][player]happy')
        self.assertEqual(self.state.world_state.get_entity_position('cup'),'player')
        self.assertEqual(self.locations.get_entity_location('cup'),'player')
        self.assertEqual(self.locations.get_entity_location('grace'),'living')
        self.assertTrue(result.world_state_effects)

    def test_put_down_uses_position_after_walk(self):
        self.executor.execute('grace','walk_to[kitchen]pick_up[cup]walk_to[living]put_down[cup]')
        self.assertEqual(self.locations.get_entity_location('cup'),'living')
        self.assertEqual(self.state.world_state.get_entity_position('cup'),'living')

    def test_invalid_sequence_changes_neither_store(self):
        for raw in ['walk_to[outside]', 'walk_to[missing]', 'walk_to[kitchen]give[cup][player]',
                    'pick_up[cup]', 'pick_up[table]', 'put_down[cup]', 'give[cup]',
                    'walk_to[kitchen]pick_up[cup]give[cup][player]', 'fly[kitchen]',
                    '[trip][walk_to][kitchen]', 'walk_to[kitchen]???']:
            with self.subTest(raw=raw):
                before = deepcopy(self.state.world_state.to_dict())
                locations = self.locations.get_all_entity_locations()
                with self.assertRaises(InvalidActionError):
                    self.executor.execute('grace',raw)
                self.assertEqual(before,self.state.world_state.to_dict())
                self.assertEqual(locations,self.locations.get_all_entity_locations())

    def test_static_location_definitions_do_not_resurrect_moved_entities(self):
        self.executor.execute('grace','walk_to[kitchen]pick_up[cup]')
        self.assertNotIn('grace',self.locations.get_entities_at_location('living')['characters'])
        self.assertNotIn('cup',self.locations.get_entities_at_location('living')['props'])
        self.assertNotIn('cup',self.locations.get_entities_at_location('kitchen')['props'])

    def test_reload_clears_old_entities_and_player(self):
        self.locations.load_from_dicts([dict(id='other')])
        self.assertEqual(self.locations.get_all_entity_locations(),{})
        self.assertEqual(self.locations.get_player_location(),'')

    def test_scene_initialization_and_parser_use_scene_library(self):
        c = DIContainer()
        c._llm_client = Mock()
        c.init_from_scene_data({'characters':[{'id':'grace','default_location':'kitchen'}],
            'action_library':[{'id':'walk_to','label':'走','description':'移动','parameters':['location']}],
            'expression_library':[], 'prop_library':[{'id':'cup','label':'杯子'}],
            'location_library':[{'id':'living','label':'客厅','adjacent':['kitchen']},
                                {'id':'kitchen','label':'厨房','adjacent':['living'],'props':['cup']}]})
        self.assertEqual(c.world_state.get_entity_position('grace'),'kitchen')
        self.assertEqual(c.location_manager.get_entity_location('cup'),'kitchen')
        self.assertEqual(c.world_state.get_entity_position('cup'),'kitchen')
        self.assertEqual(c.output_parser.valid_actions,{'walk_to'})
        self.assertIn('kitchen',c.get_character_agent('grace')._build_location_library_text())


class EngineActionsTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.e,self.loop,self.agent=engine_fixture()
        parser, locations, state = setup_world()
        self.e.container=NS(output_parser=parser)
        self.e.location_manager=locations
        self.e.state_manager=state
        self.e.world_state=state.world_state
        self.agent.generate_response.return_value=dict(dialogue='我去厨房。',actions='walk_to[kitchen]',thought='')

    async def test_success_commits_before_event_and_next_context(self):
        seen=[]
        self.loop.on('state_change')(lambda _: seen.append(self.e.world_state.get_entity_position('grace')))
        await self.e.handle_auto_beat((0,0))
        self.assertEqual(seen,['kitchen'])
        self.assertEqual(self.e.location_manager.get_entity_location('grace'),'kitchen')
        self.assertIn('walk_to[kitchen]',self.e.state_manager.get_conversation_history()[-1])
        self.agent.generate_response.return_value=dict(dialogue='到了。',actions='',thought='')
        await self.e._generate_character_response('grace','',{})
        self.assertEqual(self.agent.generate_response.call_args.args[2]['entity_positions']['grace'],'kitchen')
        self.loop.stop()

    async def test_rejection_is_reported_and_not_published_as_success(self):
        self.agent.generate_response.return_value=dict(dialogue='我试试。',actions='walk_to[outside]',thought='')
        events=[]
        self.loop.on('pipeline_event')(events.append)
        await self.e.handle_auto_beat((0,0))
        self.assertEqual(self.e.world_state.get_entity_position('grace'),'living')
        self.assertEqual(self.e.state_manager.get_conversation_turns()[-1]['actions'],'')
        self.assertEqual(events[-1]['result'],'rejected')
        self.loop.stop()

    async def test_interrupted_generation_does_not_execute_actions(self):
        started,release=asyncio.Event(),asyncio.Event()
        async def respond(*args,**kwargs):
            started.set()
            await asyncio.wait_for(release.wait(), 3)
            return dict(dialogue='走了',actions='walk_to[kitchen]',thought='')
        self.agent.generate_response.side_effect=respond
        task=asyncio.create_task(self.e.handle_auto_beat((0,0)))
        await until(started.is_set)
        self.e.invalidate_plan()
        release.set()
        await task
        self.assertEqual(self.e.location_manager.get_entity_location('grace'),'living')
        self.assertEqual(self.e.state_manager.get_conversation_history(),[])
        self.loop.stop()

    async def test_duplicate_token_does_not_repeat_pickup(self):
        self.agent.generate_response.return_value=dict(dialogue='拿到了',actions='walk_to[kitchen]pick_up[cup]',thought='')
        await self.e.handle_auto_beat((0,0))
        await self.e.handle_auto_beat((0,0))
        self.agent.generate_response.assert_called_once()
        self.assertEqual(self.e.world_state.get_entity_position('cup'),'grace')
        self.loop.stop()

    async def test_websocket_receives_actual_location_after_action(self):
        from ws_server import GameSession
        ws=Mock(); ws.send_json=AsyncMock()
        session=GameSession(ws); session.engine=self.e
        session._init_event_loop()
        await self.e.handle_auto_beat((0,0))
        await until(lambda: ws.send_json.await_count >= 3)
        messages=[c.args[0] for c in ws.send_json.call_args_list]
        locations=[m for m in messages if m['type']=='location_info']
        self.assertEqual(locations[-1]['entity_locations']['grace'],'kitchen')
        chats=[m for m in messages if m['type']=='chat']
        self.assertEqual(chats[-1]['action'],'walk_to[kitchen]')
        session.event_loop.stop()
