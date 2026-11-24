"""输出解析器 v2.0 — 解析 LLM 动作序列 → WorldState effects + AnimationCommand

输入格式: action_id[param]...expression（角色由引擎指定）
示例:     walk_to[kitchen]say[]happy；兼容旧括号格式

职责:
  1. 严格解析动作与参数，校验动作库
  2. 仅 ActionExecutor 执行成功后填写 world_state_effects
  3. 输出保留 AnimationCommand 接口供下游使用
"""
import re
from typing import List, Dict, Any, Optional, Set
from dataclasses import dataclass, field

from config.scenario_schema import ScenarioConfig


class InvalidActionError(Exception):
    """无效行为错误"""
    pass


class InvalidExpressionError(Exception):
    """无效表情错误"""
    pass


@dataclass
class ParsedAction:
    """解析后的动作（v2.0 含 WorldState effects）"""
    actor: str
    actions: List[Dict[str, Any]]
    expression: Optional[str] = None
    # v2.0: 位置变化产生的 WorldState effects
    world_state_effects: List[Dict[str, Any]] = field(default_factory=list)


@dataclass
class AnimationCommand:
    """动画指令（保留接口，供数字人/渲染系统消费）"""
    type: str  # "dialogue" | "gesture"
    actor: str
    action: Optional[str] = None
    target: Optional[str] = None
    dialogue: Optional[str] = None
    expression: Optional[str] = None


class OutputParser:
    """解析 LLM 输出为结构化数据 + WorldState effects"""

    def __init__(self, scenario_config: ScenarioConfig):
        cfg = scenario_config
        self.valid_actions = {a.id for a in cfg.action_library}
        self.valid_expressions = {e.id for e in cfg.expression_library}
        self.valid_props = {p.id for p in cfg.prop_library}
        self.pickable_props = {p.id for p in cfg.prop_library if getattr(p, "can_pick_up", True)}
        self.valid_locations = {l.id for l in cfg.location_library}
        self.valid_characters = {c.id for c in cfg.characters}
        self.scenario_config = cfg

    # ── 解析入口 ─────────────────────────────────────────────────────

    def parse(self, raw_output: str, current_location: str = "", actor: str = "") -> ParsedAction:
        """Canonical: walk_to[kitchen]give[cup][player]happy.

        Legacy bracket-only sequences remain supported; actor is never model-controlled
        when an expected actor is supplied. Effects are populated only by the executor.
        """
        raw = raw_output.strip()
        if raw.startswith("["):
            tokens = self._extract_bracketed(raw)
            if not tokens or "".join(f"[{t}]" for t in tokens) != raw:
                raise InvalidActionError("无效旧版动作格式")
            legacy_actor = tokens.pop(0)
            if actor and legacy_actor != actor:
                raise InvalidActionError("动作角色不匹配")
            actor = legacy_actor
            pieces = []
            while tokens:
                name = tokens.pop(0)
                if name in self.valid_expressions:
                    pieces.append(name)
                    continue
                if name not in self.valid_actions:
                    raise InvalidActionError(f"未知动作: {name}")
                count = 2 if name == "give" else 1 if name in {"walk_to", "pick_up", "put_down", "look_at", "pour"} else 0
                params = []
                for _ in range(count):
                    if not tokens:
                        raise InvalidActionError(f"{name} 缺少参数")
                    params.append(tokens.pop(0))
                if not count and tokens and tokens[0] not in self.valid_actions | self.valid_expressions:
                    params.append(tokens.pop(0))
                pieces.append(name + ("".join(f"[{v}]" for v in params) if params else "[]"))
            raw = "".join(pieces)
        if actor not in self.valid_characters:
            raise InvalidActionError(f"未知角色: {actor}")
        actions, expression = [], None
        pos = 0
        pattern = re.compile(r"([a-z_]+)((?:\[[^\[\]]*\])*)")
        while pos < len(raw):
            if raw[pos].isspace():
                pos += 1
                continue
            match = pattern.match(raw, pos)
            if not match:
                raise InvalidActionError(f"动作格式错误: {raw[pos:]}")
            name, brackets = match.groups()
            params = re.findall(r"\[([^\]]*)\]", brackets)
            pos = match.end()
            if name in self.valid_expressions and params in ([], [""]):
                expression = name
                continue
            if name not in self.valid_actions or not brackets:
                raise InvalidActionError(f"未知动作或缺少括号: {name}")
            required = 2 if name == "give" else 1 if name in {"walk_to", "pick_up", "put_down", "look_at", "pour"} else 0
            if required and (len(params) != required or not all(params)):
                raise InvalidActionError(f"{name} 需要 {required} 个非空参数")
            if not required and len(params) != 1:
                raise InvalidActionError(f"{name} 参数格式错误")
            action = {"type": name, "parameters": params}
            if name in {"walk_to", "look_at"}:
                action["target"] = params[0]
            if name in {"pick_up", "put_down", "give", "pour"}:
                action["prop"] = params[0]
            if name == "give":
                action["target"] = params[1]
            if name == "say":
                action["dialogue"] = params[0]
            actions.append(action)
        parsed = ParsedAction(actor, actions, expression)
        self.validate(parsed)
        return parsed

    def validate(self, parsed: ParsedAction):
        if parsed.actor not in self.valid_characters:
            raise InvalidActionError("未知角色")
        for action in parsed.actions:
            kind = action["type"]
            if kind not in self.valid_actions:
                raise InvalidActionError(f"未知动作: {kind}")
            if "prop" in action and action["prop"] not in self.valid_props:
                raise InvalidActionError(f"未知物品: {action['prop']}")
            target = action.get("target")
            if kind == "walk_to" and target not in self.valid_locations:
                raise InvalidActionError(f"未知地点: {target}")
            if kind == "give" and (target not in self.valid_characters | {"player"} or target == parsed.actor):
                raise InvalidActionError(f"无效接收者: {target}")
            if kind == "look_at" and target not in self.valid_characters | self.valid_props | self.valid_locations | {"player"}:
                raise InvalidActionError(f"未知注视目标: {target}")
        if parsed.expression and parsed.expression not in self.valid_expressions:
            raise InvalidExpressionError(parsed.expression)

    def serialize(self, parsed: ParsedAction) -> str:
        return "".join(a["type"] + "".join(f"[{p}]" for p in a["parameters"])
                       for a in parsed.actions) + (parsed.expression or "")

    # ── AnimationCommand 转换（保留接口）────────────────────────────

    def to_animation_commands(self, parsed: ParsedAction) -> List[AnimationCommand]:
        """转换为动画指令"""
        commands: list[AnimationCommand] = []
        for action in parsed.actions:
            if action.get("type") == "say":
                commands.append(AnimationCommand(
                    type="dialogue",
                    actor=parsed.actor,
                    dialogue=action.get("dialogue"),
                    expression=parsed.expression,
                ))
            else:
                commands.append(AnimationCommand(
                    type="gesture",
                    actor=parsed.actor,
                    action=action.get("type"),
                    target=action.get("target") or action.get("prop"),
                ))
        return commands

    # ── 内部工具 ─────────────────────────────────────────────────────

    def _extract_bracketed(self, raw: str) -> List[str]:
        return re.findall(r'\[(.*?)\]', raw)
