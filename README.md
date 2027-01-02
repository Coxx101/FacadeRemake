# FacadeRemake 项目环境配置指南

> 交互叙事编辑器 - 基于 LLM 的互动叙事游戏引擎

---

## 本地快速启动

保留原有项目管理、Design 画布与三栏 Play 界面。下面的命令从仓库根目录执行，推荐 Python 3.12 和 Node.js 22 LTS。先按第四节在本地设置 `prototype/.env.local`。云端密钥不会随 Git 同步，请勿把密钥提交到仓库。

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r prototype/requirements.txt
cd frontend
npm ci
npm run dev
```

macOS 或 Linux 用 `python3 -m venv .venv` 和 `source .venv/bin/activate` 替代前两行。前端会用当前环境的 Python 启动后端，使用同一套终端运行命令。打开 Vite 显示的本地地址，在「我的项目」找到「晚餐派对」并点击「游玩」。如果 8000 被占用，在启动前设置环境变量 `FACADE_PORT` 为其他空闲端口。开发服务没有用户鉴权，请勿公开到互联网。

- 默认「标准模式」保留原来的导演、角色和动作流程，读取当前编辑项目。自定义立绘、背景优先。在 2D 模式下，没有立绘时，原有框内显示线条人物和表情。
- 未修改的内置晚餐模板可以在底部状态栏切换「即兴对话 · 中文」或「即兴对话 · EN」。切换会重新开局。此模式每轮请求一次模型生成对白及双方表情，共享原有剧情阶段和两种结局。开场问候、调停提示和结局使用预写文本。界面和结局文字保持中文。
- 在原有 INPUT 框输入对白，回车发送，空回车保持沉默。试试「Grace，你最近还在画画吗？」。模型调用可能产生费用，请勿输入敏感信息。

### 第一人称公寓

[三栏界面实机截图](docs/apartment.png) · [全屏实机截图](docs/apartment-full.png) · [角色表情对照图](docs/expressions.png)

3D 公寓保留了窗外的蓝灰色夜景和细雨。系统开启「减少动态效果」后，窗外的雨丝会隐藏。角色听到同伴说话时会先移开视线，再转头看向对方。说完台词后，笑容会慢慢收住。

表情图上排是 Trip，下排是 Grace，从左到右依次为平静、欣喜、难过、生气、思索、局促、轻笑和疑惑。

更新后请在 frontend 目录执行 `npm ci` 安装 Three.js。内置「晚餐派对」在 THE STAGE 中默认打开 3D 公寓。舞台标题栏可切换「2D 立绘」和「3D 公寓」，切换视图会保留本局进度。使用自定义立绘或背景时优先进入 2D。3D 需要浏览器支持 WebGL 2，加载失败时可点击提示返回立绘。

- 点击舞台空白处获得键盘焦点。鼠标拖动环视，WASD 移动，方向键左右转向、上下前进后退。R 回到当前房间的预设视角。初始位置朝向阳台，左手边是厨房，右手边是餐厅。
- 走过门口或点击 LOCATION 都会同步到后端。每次切换房间计一回合，同一房间内环视和走动不计回合。回退恢复到该房间的预设视角。
- 点击角色会在输入框填入名字，也可以按 Enter 聚焦输入框。输入后回车发送。试试先走到餐厅，再邀请 Grace 来谈谈她的画。角色会按剧情决定是否过来。
- 「全屏」提供字幕和输入框。按 Esc 或点击「退出全屏」回到三栏界面。启用语音后，声音会根据角色的位置调整声道和音量。
- 这一版使用固定的四房间布局。家具与餐具是场景装饰，暂不支持玩家直接拾取或递交。角色走动根据后端的房间变化在前端播放。

在 frontend 下执行 `node --experimental-strip-types --test tests/apartment.test.mjs` 可验证房间落点、碰撞边界和角色路径，需 Node.js 22.6 或更新版本。

### 地点、回退与调试

- 在 LOCATION 点击蓝色相邻房间即可移动。黄色表示当前位置，灰色表示需要绕行。三个模式中，玩家每次成功移动都计一回合。地图下方显示当地人物和物品，2D 舞台只显示同室角色。可以试试先去餐厅，再输入「Grace，过来餐厅坐坐吧」。角色是否接受邀请由当时的对话决定。
- 「回退」按玩家操作逐步撤销对话、沉默或移动。服务器会恢复操作前的剧情、回合、人物与物品位置、世界状态和游戏日志，最多保留最近 30 步。回退后等待你重新输入。重置、切换模式、离开游玩或断开连接都会结束当前会话。
- 展开 DEBUG 可查看流水线与模型请求。调试记录可能含有剧情剧透和玩家输入。状态页的修改由服务器校验并确认，后续剧情仍可能改动这些数值。回退不会撤销已发生的模型调用或费用。

### 可选语音

默认使用字幕。如果需要语音，在仓库根目录激活同一个虚拟环境后运行 `python prototype/install_voice.py`，再勾选 Play 底部的「语音」。也可加 `--language zh` 或 `--language en` 只安装一种语言。标准模式默认用中文音色。语音通过本机 Sherpa-ONNX 合成，不需要额外的语音服务密钥。

脚本从 [Sherpa-ONNX Releases](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) 下载 VITS AISHELL-3 和 Piper Ryan、Lessac，校验 SHA-256 后存入忽略版本管理的 `prototype/.voices/`。首次合成可能较慢。模型文件不随源码分发，使用前请核对相应模型与数据集许可。Ryan 模型卡标注训练集使用 CC BY-NC-SA 4.0，Lessac 的许可见其模型卡链接。

## 一、系统环境要求

### 1.1 操作系统要求

| 系统 | 版本要求 | 推荐程度 |
|------|----------|----------|
| Windows | Windows 10 20H2 或更高 | ✅ 推荐 |
| macOS | macOS 12+ | ⚠️ 测试有限 |
| Linux | Ubuntu 20.04+ | ⚠️ 测试有限 |

### 1.2 硬件配置建议

| 配置项 | 最低要求 | 推荐配置 |
|--------|----------|----------|
| CPU | Intel i5 / AMD Ryzen 5 | Intel i7 / AMD Ryzen 7 |
| 内存 | 8 GB RAM | 16 GB RAM |
| 存储 | 10 GB 可用空间 | 20 GB 可用空间 |
| 网络 | 稳定互联网连接 | 高速网络（用于 LLM API 调用） |

---

## 二、必备软件安装指南

### 2.1 Node.js

**版本要求**: Node.js 20.x LTS 或更高（推荐 20.10.0+）

#### Windows 安装步骤：

1. 访问 [Node.js 官网](https://nodejs.org/)
2. 下载 **LTS 版本**（推荐 20.x）
3. 运行安装程序，**务必勾选 "Add to PATH" 选项**
4. 完成安装后，**重启终端**

#### 验证安装：

```bash
node --version   # 应显示 v20.x.x 或更高
npm --version    # 应显示 10.x.x 或更高
```

### 2.2 Python

**版本要求**: Python 3.10+

#### Windows 安装步骤：

1. 访问 [Python 官网](https://www.python.org/)
2. 下载 Python 3.10 或更高版本
3. 运行安装程序，**勾选 "Add Python to PATH"**
4. 完成安装后，**重启终端**

#### 验证安装：

```bash
python --version  # 应显示 Python 3.10.x 或更高
pip --version     # 应显示对应版本
```

### 2.3 Git（可选）

**用途**: 代码版本管理

#### 安装步骤：

1. 访问 [Git 官网](https://git-scm.com/)
2. 下载并安装 Git for Windows
3. 安装完成后打开终端验证：

```bash
git --version
```

---

## 三、项目克隆与依赖安装

### 3.1 获取项目代码

如果尚未获取代码，使用以下命令克隆：

```bash
git clone <repository-url>
cd FacadeRemake
```

### 3.2 安装前端依赖

```bash
cd frontend
npm install
```

### 3.3 安装后端依赖

```bash
cd prototype

# 创建虚拟环境（推荐）
python -m venv .venv

# 激活虚拟环境
# Windows PowerShell
.venv\Scripts\Activate.ps1
# Windows Command Prompt
.venv\Scripts\activate.bat

# 安装依赖
pip install -r requirements.txt
```

---

## 四、环境变量配置

### 4.1 创建环境配置文件

在 `prototype` 目录下创建 `.env.local` 文件：

```ini
# ──────────────────────────────────────────────────────────────
# LLM 配置 - 必填
# ──────────────────────────────────────────────────────────────

# 选择 LLM 提供商 (openai 或 deepseek)
LLM_PROVIDER=deepseek

# DeepSeek API Key (推荐，免费额度充足)
DEEPSEEK_API_KEY=your_deepseek_api_key_here

# 或使用 OpenAI API Key
# OPENAI_API_KEY=your_openai_api_key_here

# ──────────────────────────────────────────────────────────────
# 可选配置
# ──────────────────────────────────────────────────────────────

# 指定模型（默认使用预设值）
# LLM_MODEL=gpt-4o-mini
# LLM_BASE_URL=https://api.deepseek.com

# 调试模式
# DEBUG=true
```

### 4.2 API Key 获取方法

| 提供商 | 官网地址 | 免费额度 |
|--------|----------|----------|
| DeepSeek | [platform.deepseek.com](https://platform.deepseek.com/) | ✅ 有免费额度 |
| OpenAI | [platform.openai.com](https://platform.openai.com/) | ❌ 需付费 |

---

## 五、项目启动

### 5.1 自动启动（推荐）

前端启动时会自动拉起后端服务：

```bash
cd frontend
npm run dev
```

**预期输出**:

```
  ┌─────────────────────────────────────────────────────┐
  │  Starting Python backend...                         │
  │  python ws_server.py  (port 8000)                   │
  └─────────────────────────────────────────────────────┘

  [Backend] Uvicorn running on http://0.0.0.0:8000

  VITE v6.5.0  ready in 1234 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

### 5.2 手动启动（调试用）

**终端 1 - 启动后端**:

```bash
cd prototype
python ws_server.py
```

**终端 2 - 启动前端**:

```bash
cd frontend
npm run dev
```

---

## 六、访问项目

启动成功后，在浏览器中访问：

| 服务 | URL | 说明 |
|------|-----|------|
| 前端应用 | http://localhost:5173 | 主应用入口 |
| 后端健康检查 | http://localhost:8000/api/health | 验证后端是否正常 |

---

## 七、常见问题排查

### 7.1 npm 命令不可用

**问题**: `npm : 无法将“npm”项识别为 cmdlet`

**解决方案**:

1. 确认 Node.js 安装时勾选了 "Add to PATH"
2. 重启终端或电脑
3. 手动添加环境变量：
   - 打开系统属性 → 高级 → 环境变量
   - 在 PATH 中添加 `C:\Program Files\nodejs\`

### 7.2 vite 不是内部或外部命令

**问题**: `'vite' 不是内部或外部命令`

**解决方案**:

```bash
cd frontend
rm -rf node_modules package-lock.json
npm install
```

### 7.3 rollup 依赖错误

**问题**: `Cannot find module @rollup/rollup-win32-x64-msvc`

**解决方案**:

```bash
cd frontend
rm -rf node_modules package-lock.json
npm config set registry https://registry.npmmirror.com/
npm install
```

### 7.4 LLM API Key 错误

**问题**: `未提供 API Key`

**解决方案**:

1. 确认 `.env.local` 文件已创建在 `prototype` 目录下
2. 检查 API Key 是否正确填写
3. 确保环境变量名称正确（如 `DEEPSEEK_API_KEY`）

### 7.5 端口占用

**问题**: `Address already in use`

**解决方案**:

```bash
# Windows - 查找占用端口的进程
netstat -ano | findstr :8000
taskkill /F /PID <进程ID>
```

---

## 八、验证环境配置

### 8.1 基础验证

```bash
# 检查 Node.js
node --version

# 检查 Python
python --version

# 检查后端服务
curl http://localhost:8000/api/health
# 预期输出: {"status": "ok", "service": "facade_remake", "version": "2.0"}

# 检查前端服务
curl http://localhost:5173
# 预期输出: HTML 内容
```

### 8.2 功能验证

1. 打开浏览器访问 http://localhost:5173
2. 点击「新建项目」按钮
3. 创建一个简单的叙事蓝图
4. 进入 Play 模式，验证 LLM 响应是否正常

---

## 九、项目结构说明

```
FacadeRemake/
├── frontend/           # React 前端
│   ├── src/           # 源代码
│   │   ├── components/ # UI 组件
│   │   ├── store/      # 状态管理
│   │   └── data/       # 数据配置
│   └── vite.config.ts  # Vite 配置（含后端自动启动）
├── prototype/          # Python 后端
│   ├── facade_remake/  # 核心业务模块
│   │   ├── engine/     # 游戏引擎
│   │   ├── agents/     # AI 代理
│   │   └── core/       # 核心组件
│   └── ws_server.py    # WebSocket 服务入口
└── Framework/          # 文档与设计说明
```

---

## 十、技术支持

如果遇到问题，请检查：

1. Node.js 版本 >= 20.x
2. Python 版本 >= 3.10
3. LLM API Key 已正确配置
4. 网络连接正常

---

**文档版本**: v1.0  
**最后更新**: 2026年6月