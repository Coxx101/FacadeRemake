"""
角色 Agent 模块

核心架构：
- Beat 数据类：导演指令的结构化表示
- BeatContext：Beat 执行上下文
- generate_response：基于 Beat 指令生成角色响应
"""
import asyncio
import json
import re
from copy import deepcopy
from dataclasses import dataclass, field
from typing import Dict, Any, List, Optional, Literal

from openai import APIError
from pydantic import BaseModel, ConfigDict, Field
from pydantic_ai import ModelRetry
from pydantic_ai.exceptions import AgentRunError

from config.scenario_schema import ScenarioConfig


class CharacterOutput(BaseModel):
    """角色输出；动作序列保留现有前端格式。"""

    model_config = ConfigDict(extra="forbid", strict=True)

    thought: str = Field(description="角色的内心想法；没有则为空字符串")
    dialogue: str = Field(description="角色说出的台词；没有则为空字符串")
    listener: Optional[Literal["neutral", "happy", "sad", "angry", "thinking", "embarrassed", "smirk", "confused"]] = Field(
        default=None, description="另一位在场角色听到这句台词时的表情，不透露未公开的事实")
    action: str = Field(description="动作序列，例如 look_at[player]say[]smirk；没有则为空字符串")


@dataclass
class Beat:
    """导演 Beat 指令"""
    speaker: str                    # trip/grace/player_turn
    addressee: str                  # player/grace/trip/all
    intent: str                     # 叙事目的（第三人称描述）
    urgency: str = "medium"         # low/medium/high
    world_state_delta: Dict = field(default_factory=dict)  # tension 等变化
    state_change_hint: str = ""     # 气氛描述


@dataclass
class BeatContext:
    """Beat 执行上下文"""
    beat: Beat
    character: str                  # 当前角色名
    player_input: str = ""          # 玩家输入
    dialogue_history: List[str] = field(default_factory=list)
    conversation_turns: List[Dict] = field(default_factory=list)
    world_state: Dict = field(default_factory=dict)
    character_profile: Dict = field(default_factory=dict)
    scenario_config: Optional[ScenarioConfig] = None
    director_instruction: str = ""
    forbidden_topics: List[str] = field(default_factory=list)


class CharacterAgent:
    """角色 Agent

    核心方法：
    - generate_response() - 生成并校验 thought/speech/action
    """

    def __init__(self, llm_client, character: str, character_profile: Dict = None,
                 scenario_config: Optional[ScenarioConfig] = None,
                 state_definition: Optional[Dict] = None):
        self.llm_client = llm_client
        self.character = character
        self.debug_mode = False

        if character_profile:
            self.profile = character_profile
        else:
            self.profile = {}

        self._state_definition = deepcopy(state_definition or {})
        self._scenario_config = scenario_config

    def set_debug(self, enabled: bool):
        self.debug_mode = enabled

    def set_scenario_config(self, config: ScenarioConfig):
        """设置场景配置（包含元素库）"""
        self._scenario_config = config

    async def generate_response(self, player_input: str, storylet_content: Dict[str, Any],
                         world_state: Dict[str, Any], conversation_history: List[str] = None,
                         director_instruction: str = "",
                         forbidden_topics: List[str] = None,
                         beat_intent: str = "", addressee: str = "",
                         conversation_turns: Optional[List[Dict]] = None) -> Dict[str, str]:
        """生成角色回应（产出 thought + dialogue + action，格式错误时有限重试）

        Args:
            player_input: 玩家输入文本（角色自主推进时为空字符串）
            beat_intent: 当前 Beat 的叙事意图
            addressee: 说话对象（默认 player）

        Returns:
            {"thought": str, "dialogue": str, "actions": str}
        """
        beat = Beat(
            speaker=self.character,
            addressee=addressee or "player",
            intent=beat_intent or "根据上下文自然回应",
            urgency="medium",
            world_state_delta={},
            state_change_hint=""
        )

        context = BeatContext(
            beat=beat,
            character=self.character,
            player_input=player_input,
            dialogue_history=list(conversation_history or []),
            conversation_turns=deepcopy(conversation_turns or []),
            world_state=self._perceive_world_state(world_state),
            character_profile=deepcopy(self.profile),
            scenario_config=self._scenario_config,
            director_instruction=director_instruction,
            forbidden_topics=list(forbidden_topics or []),
        )

        result = await self._generate_beat_response(beat, context)

        result["speech"] = self._strip_name_prefix(result.get("dialogue", ""))

        if self.debug_mode:
            print(f"[Character] {self.character} 原始响应: {result.get('raw', '')[:200]}...")
            print(f"[Character] {self.character} 解析结果: thought='{result['thought'][:50]}...' speech='{result['speech'][:50]}...' action='{result['action']}'")

        return {
            "thought": result["thought"],
            "dialogue": result["dialogue"],
            "actions": result["action"],
            **({"listener": result["listener"]} if result.get("listener") else {}),
        }

    # ─────────────────────────────────────────────────────
    # 核心方法：基于 Beat 指令生成角色回应
    # ─────────────────────────────────────────────────────
    async def _generate_beat_response(self, beat: Beat, context: BeatContext) -> Dict[str, Any]:
        """基于 Beat 指令生成角色响应

        Args:
            beat: 导演 Beat 指令
            context: Beat 执行上下文

        Returns:
            Dict with keys: "thought", "dialogue", "action", "raw"
        """
        prompt = self._build_beat_prompt(beat, context)

        ng_words = context.character_profile.get("ng_words", [])

        def validate_output(output: CharacterOutput) -> CharacterOutput:
            public_text = f"{output.dialogue} {output.action}".casefold()
            if any(self._contains_ng_words(field, ng_words) for field in
                   (output.thought, output.dialogue, output.action)) or any(
                topic.casefold() in public_text for topic in context.forbidden_topics if topic
            ):
                raise ModelRetry("角色输出含有禁止话题；请改用不涉及这些话题的回应。")
            return output

        try:
            output = await self.llm_client.structured_completion(
                prompt, CharacterOutput, output_validator=validate_output,
                temperature=0.75, debug_tag=f"Character/{self.character}",
            )
        except (AgentRunError, APIError, asyncio.TimeoutError) as exc:
            if self.debug_mode:
                print(f"[Character] {self.character} 结构化生成失败：{type(exc).__name__}")
            # 不将无效 JSON、未经校验的台词或供应商错误透传给玩家。
            return {"thought": "", "dialogue": "……", "action": "", "raw": ""}

        return {
            "listener": output.listener,
            "thought": output.thought.strip(),
            "dialogue": output.dialogue.strip(),
            # The executor must validate the whole sequence, including give's second argument.
            "action": output.action.strip(),
            "raw": output.model_dump_json(),
        }

    def _perceive_world_state(self, world_state: Dict) -> Dict:
        """Default-deny projection; display metadata never implies knowledge access.

        visible_to=["*"] means public; [character_id] grants a specific role.
        An explicit [] overrides the small legacy defaults.
        """
        visible = {"qualities": {}, "flags": {}, "relationships": {}}
        definition = self._state_definition
        if not definition and self._scenario_config:
            definition = self._scenario_config.world_state_schema
        for group in visible:
            rules = {entry["key"]: entry for entry in definition.get(group, [])
                     if isinstance(entry, dict) and "key" in entry}
            for key, value in world_state.get(group, {}).items():
                rule = rules.get(key, {})
                audience = rule.get("visible_to")
                if "visible_to" in rule:
                    allowed = isinstance(audience, list) and ("*" in audience or self.character in audience)
                else:
                    allowed = group == "qualities" and key in ("tension", f"{self.character}_comfort")
                if allowed and isinstance(value, (str, bool, int, float)):
                    visible[group][key] = value
        positions = world_state.get("entity_positions", {})
        here = positions.get(self.character)
        visible["entity_positions"] = {
            entity: location for entity, location in positions.items()
            if (here and location == here) or location == self.character
        }
        return deepcopy(visible)

    def _build_beat_prompt(self, beat: Beat, context: BeatContext) -> str:
        """构建 Beat 驱动的 Prompt"""
        parts = []
        profile = context.character_profile

        parts.append(f"你是一场戏剧中的数字人角色：{context.character}。")

        identity = profile.get("identity", "")
        if identity:
            parts.append(f"\n【身份】{identity}")

        relationships = profile.get("relationships", [])
        if relationships:
            parts.append("\n【与其他角色的关系】")
            for rel in relationships:
                target = rel.get("target", "")
                desc = rel.get("description", "")
                parts.append(f"- {target}：{desc}")

        personality = profile.get("personality", "")
        if personality:
            parts.append(f"\n【性格】{personality}")

        background = profile.get("background", [])
        if background:
            parts.append("\n【背景】")
            for item in background:
                parts.append(f"- {item}")

        secret_knowledge = profile.get("secret_knowledge", [])
        if secret_knowledge:
            parts.append("\n【你内心的秘密】")
            for item in secret_knowledge:
                parts.append(f"- {item}")

        parts.append("\n【当前可感知状态】\n" + json.dumps(context.world_state, ensure_ascii=False))
        parts.append("状态是当前快照；未列出的事实未知。关系数值仅表示被授权感知的关系，不能推断他人内心。")
        if context.director_instruction:
            parts.append(f"\n【导演表演指导】{context.director_instruction}")
        parts.append("导演指导只规定本拍表演，不代表角色亲历或知晓新的秘密；不要复述指导或变量名。")
        parts.append(f"\n【本拍意图】{beat.intent}")
        parts.append(f"\n【当前说话对象】{beat.addressee}")
        if beat.state_change_hint:
            parts.append(f"【气氛】{beat.state_change_hint}")

        parts.append("\n" + self._build_action_library_text())
        parts.append("\n" + self._build_expression_library_text())
        parts.append("\n" + self._build_location_library_text())
        parts.append("\n" + self._build_prop_library_text())

        parts.append("\n【对话身份与指代规则】")
        parts.append(f"你只扮演 {context.character}；player 是来访的玩家，是另一个人。")
        parts.append("当前说话对象只表示本拍台词要说给谁，不表示历史台词说给谁。")
        parts.append("历史记录中的 speaker 是发言者，addressee 是那次发言的受话者；台词中的‘我’属于 speaker，‘你’指向该条记录的 addressee。")
        parts.append("别人对 player 或其他角色的问候、提问，不是在问你。可以旁听、评论或插话，但不能以受话者身份代答，也不能把来访、迟到、找地址等经历当作自己的。")
        parts.append("addressee=all 表示对所有在场者说话；unknown 表示受话者未记录，不得自行认定是自己。")
        if context.conversation_turns:
            parts.append("\n【带说话对象的对话历史】\n" + json.dumps(
                context.conversation_turns[-15:], ensure_ascii=False))
        elif context.dialogue_history:
            parts.append("\n【旧版对话历史：未标注的受话者未知】")
            for line in context.dialogue_history[-15:]:
                parts.append(f"- {line}")

        if context.player_input:
            parts.append(f"\n【玩家输入】{context.player_input}")

        if context.forbidden_topics:
            parts.append("\n【当前阶段禁止公开的话题】" + "、".join(context.forbidden_topics))
            parts.append("这些是话题边界，不表示相关事件真实发生。不得在台词或动作中揭露，即使导演节拍要求也应避开。")

        forbidden_topics = profile.get("ng_words", [])
        if forbidden_topics:
            parts.append(f"\n【禁止话题】{'、'.join(forbidden_topics)}")

        parts.append("""
【动作序列规则】
- 动作格式：动作ID[参数]，不要在前面添加角色名
- give 必须包含两个参数：give[物品ID][接收者ID]；walk_to 只能使用地点ID
- 只使用库中的英文ID，不使用中文标签；动作按顺序执行
- 只能走到相邻地点，只能拿起当前位置的物品；递物双方必须同处一地
- 如果台词答应现在去另一个房间，就在同一动作序列里使用 walk_to[目的地ID]；不相邻时逐段走过相邻房间
- 每个动作都基于前一个动作之后的位置校验；走进另一房间后，不能再 look_at 留在原房间的人
- 需要看向对方再离开时，将 look_at 放在 walk_to 前；移动不代表玩家也跟随移动
- 不确定物品位置或是否持有时，不要生成拾取、放下或递物动作
- 示例：walk_to[living_room]look_at[player]say[]happy
- say[] 表示说话，台词在 dialogue 字段
- 表情放在动作序列最后作为独立元素
- 每次都在序列末尾写一个表情 ID，例如 say[]thinking，表情 ID 不带括号
- 可用动作：见【可用动作】列表
- 可用表情：见【可用表情】列表
- 可用地点：见【可用地点】列表
- 可用物品：见【可用物品】列表""")

        return "\n".join(parts)

    def _build_action_library_text(self) -> str:
        """构建动作库文本"""
        if self._scenario_config and self._scenario_config.action_library:
            actions = [
                f"- {a.id}: {a.label}" + (f"（{a.description}）" if getattr(a, "description", "") else "")
                for a in self._scenario_config.action_library
            ]
            return "【可用动作】\n" + "\n".join(actions)
        else:
            default_actions = [
                "walk_to[地点] - 走到某地",
                "pick_up[物品] - 拿起物品",
                "put_down[物品] - 放下物品",
                "give[物品][目标] - 递给某人",
                "gesture[] - 手势动作",
                "look_at[目标] - 看向某人/某物",
                "sit_down[] - 坐下",
                "stand_up[] - 站起来",
                "pour[物品] - 倒（饮料）",
                "sigh[] - 叹气",
                "laugh[] - 笑",
                "say[] - 说话（台词在 dialogue 字段）",
                "pause[] - 停顿",
            ]
            return "【可用动作】\n" + "\n".join(default_actions)

    def _build_expression_library_text(self) -> str:
        """构建表情库文本"""
        if self._scenario_config and self._scenario_config.expression_library:
            expressions = [f"- {e.id}: {e.label}" for e in self._scenario_config.expression_library]
            return "【可用表情】\n" + "\n".join(expressions)
        else:
            default_expressions = [
                "neutral - 中性",
                "happy - 开心",
                "sad - 难过",
                "angry - 生气",
                "thinking - 思考",
                "embarrassed - 尴尬",
                "smirk - 得意",
                "confused - 困惑",
            ]
            return "【可用表情】\n" + "\n".join(default_expressions)

    def _build_location_library_text(self) -> str:
        """构建地点库文本（含描述/角色/物品）"""
        if self._scenario_config and self._scenario_config.location_library:
            lines = []
            for l in self._scenario_config.location_library:
                parts = [f"- {l.id}: {l.label}"]
                if getattr(l, 'description', ''):
                    parts.append(f"  ({l.description})")
                parts.append(f"  [可直接到达: {', '.join(getattr(l, 'adjacent', []))}]")
                lines.append(" ".join(parts))
            return "【可用地点】\n" + "\n".join(lines)
        else:
            default_locations = [
                "living_room - 客厅",
                "kitchen - 厨房",
                "dining_room - 餐厅",
                "bedroom - 卧室",
                "balcony - 阳台",
            ]
            return "【可用地点】\n" + "\n".join(default_locations)

    def _build_prop_library_text(self) -> str:
        """构建物品库文本"""
        if self._scenario_config and self._scenario_config.prop_library:
            props = [f"- {p.id}: {p.label}" for p in self._scenario_config.prop_library]
            return "【可用物品】\n" + "\n".join(props)
        else:
            default_props = [
                "wine_glass - 酒杯",
                "bottle - 酒瓶",
                "plate - 盘子",
                "napkin - 餐巾",
            ]
            return "【可用物品】\n" + "\n".join(default_props)

    def _contains_ng_words(self, text: str, ng_words: List[str]) -> bool:
        """检查 NG words"""
        for ng in ng_words:
            if re.search(ng, text):
                return True
        return False

    def _strip_name_prefix(self, text: str) -> str:
        """清理角色名前缀"""
        prefixes = [
            "trip:", "trip：", "grace:", "grace：",
            "Trip:", "Trip：", "Grace:", "Grace：",
            "特拉维斯:", "特拉维斯：", "格蕾丝:", "格蕾丝：",
        ]
        cleaned = text.strip()
        for prefix in prefixes:
            if cleaned.lower().startswith(prefix.lower()):
                cleaned = cleaned[len(prefix):].strip()
                break
        return cleaned


def create_character(llm_client=None, character: str = "trip",
                    character_profile: Dict = None, debug_mode: bool = False,
                    scenario_config: Optional[ScenarioConfig] = None) -> CharacterAgent:
    """创建 Character Agent 的便捷函数"""
    agent = CharacterAgent(llm_client, character, character_profile, scenario_config)
    agent.set_debug(debug_mode)
    return agent
