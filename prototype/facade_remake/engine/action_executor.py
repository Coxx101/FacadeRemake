"""Validate a complete action sequence against a snapshot, then commit it once."""
from facade_remake.engine.output_parser import InvalidActionError


class ActionExecutor:
    def __init__(self, parser, locations, state_manager):
        self.parser = parser
        self.locations = locations
        self.state_manager = state_manager

    def execute(self, actor, raw):
        parsed = self.parser.parse(raw, actor=actor)
        if not self.locations:
            raise InvalidActionError('位置系统未初始化')
        positions = self.locations.get_all_entity_locations()
        original = dict(positions)
        player_location = self.locations.get_player_location()

        def room(entity):
            value = player_location if entity == 'player' else positions.get(entity)
            if value in self.parser.valid_characters | {'player'}:
                return player_location if value == 'player' else positions.get(value)
            return value

        for action in parsed.actions:
            kind = action['type']
            here = positions.get(actor)
            prop, target = action.get('prop'), action.get('target')
            if kind == 'walk_to':
                if not here or not self.locations.can_move_to(here, target):
                    raise InvalidActionError(f'{actor} 无法从 {here} 到达 {target}')
                positions[actor] = target
            elif kind == 'pick_up':
                if prop not in self.parser.pickable_props or not here or positions.get(prop) != here:
                    raise InvalidActionError(f'{prop} 不可拾取或不在当前位置')
                positions[prop] = actor
            elif kind == 'put_down':
                if positions.get(prop) != actor or not here:
                    raise InvalidActionError(f'{actor} 未持有 {prop}')
                positions[prop] = here
            elif kind == 'give':
                if positions.get(prop) != actor or not here or room(target) != here:
                    raise InvalidActionError(f'无法将 {prop} 递给 {target}：未持有或不在同一地点')
                positions[prop] = target
            elif kind == 'pour':
                if not here or (positions.get(prop) != actor and positions.get(prop) != here):
                    raise InvalidActionError(f'{prop} 不在手中或当前位置')
            elif kind == 'look_at':
                visible = target == here if target in self.parser.valid_locations else room(target) == here
                if not here or not visible:
                    raise InvalidActionError(f'{target} 不在可见范围')
        effects = [{'key': key, 'op': 'move', 'value': value}
                   for key, value in positions.items() if original.get(key) != value]
        # No callbacks or awaits between committing the two stores.
        self.locations.commit_entity_locations(positions)
        self.state_manager.world_state.entity_positions = {**positions, 'player': player_location}
        parsed.world_state_effects = effects
        if effects:
            self.state_manager._notify_listeners({'entity_positions': dict(positions)}, '角色动作执行')
        return parsed
