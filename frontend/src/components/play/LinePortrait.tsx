import { moods, type Mood, type Role } from './moods'
import './portrait.css'

const poses = {
  // 眉心高度、眼睛开度、嘴角、头部倾角、视线偏移
  neutral: [0, 1, 1, 0, 0], happy: [3, .8, 10, 3, 0],
  sad: [7, .75, -7, -5, 1], angry: [-7, .72, -4, 2, 0],
  thinking: [2, .86, 0, 5, -4], embarrassed: [4, .82, 3, -4, 4],
  smirk: [-1, .74, 7, -3, 1], confused: [4, 1.12, -1, 6, 0],
}

type Props = { role: Role; mood: Mood; listening: boolean; speaking: boolean }

export default function LinePortrait({ role, mood, listening, speaking }: Props) {
  const trip = role === 'trip'
  const [brow, open, curve, tilt, gaze] = poses[mood]
  const ink = '#141414'
  const skin = trip ? '#ffcc99' : '#ffddbb'
  const hair = trip ? '#663300' : '#800000'
  const pupil = gaze + (listening ? 3 : 0)
  const corner = mood === 'smirk' ? -5 : 0
  return (
    <svg className={'line-portrait ' + role} viewBox="0 0 156 216" role="img"
      aria-label={role + ' · ' + moods[mood]} shapeRendering="crispEdges"
      stroke={ink} strokeWidth="1.7" strokeLinejoin="round" fill={skin}>
      <g transform={trip ? '' : 'translate(156 5) scale(-1 1)'}>
        {!trip && <path fill={hair} d="M35 57 Q17 123 9 149 L143 154 Q123 117 126 67Z"/>}
        <path d="M59 106L56 136L33 146L80 194L128 147L102 136L99 102Z"/>
        {trip ? <>
          <path fill="#008080" d="M3 216L9 167L14 157L55 134L84 161L104 135L144 157L150 173L155 216Z"/>
          <path fill="white" d="M56 128L43 142L66 171L84 161L98 171L113 142L103 128L84 161Z"/>
          <path fill="none" d="M84 161V215M23 167L26 193M135 168L132 193M102 182H124"/>
          <circle cx="90" cy="180" r="2" fill="white"/>
        </> : <>
          <path fill="#cc3366" d="M3 216L7 166Q10 148 53 135L82 174L105 135Q144 148 147 166L151 216Z"/>
          <path fill="none" d="M24 168L27 193M129 168L126 193M59 141L82 160L102 141"/>
          <path fill="#ffff00" d="M82 156L86 161L82 166L78 161Z"/>
        </>}
        <g transform={'rotate(' + tilt + ' 79 114)'}>
          <path fill={hair} d={trip
            ? 'M34 83L23 46L32 47L25 29L41 34L39 14L59 20L76 7L81 14Q112 7 123 30L131 28L122 75Z'
            : 'M26 92Q11 9 79 10Q138 7 128 108L119 126L88 116L35 116Z'}/>
          <path d={trip
            ? 'M42 66L43 42L99 28L119 47L121 79L114 107L97 127L76 127L48 107L42 89Q27 94 29 72Q30 62 42 66Z'
            : 'M44 61L71 31L113 43L121 68L116 97Q107 119 87 127L77 126L49 104L44 88Q31 88 32 71Q33 61 44 66Z'}/>
          <path fill="none" d="M35 72L40 75L39 81"/>
          <path fill={hair} d={trip
            ? 'M34 56L45 29L101 23L117 34L121 57L103 35L89 45L91 36L68 46L71 39L50 50L47 75L41 67Z'
            : 'M33 63L38 34L64 19L104 23L120 40L126 62Q100 57 76 32Q65 52 44 61L42 75Z'}/>
          <path stroke={trip ? '#cc9966' : '#ff9966'} fill="none" d="M43 38L58 26L73 23M54 36L65 30"/>
          {!trip && <circle cx="39" cy="90" r="5" fill="#ffff00"/>}
          {[64,103].map((x,i) => {
            const lift = i===0 && mood==='confused' ? 6 : 0
            return <g key={x} transform={'translate('+x+' 73) scale('+(i?-1:1)+' 1)'}>
              <path fill={hair} d={'M-13 -10L-6 '+(-15-lift)+'L11 '+(-13-brow-lift)+'v3L-6 '+(-12-lift)+'Z'}/>
              <g transform={'scale(1 '+open+')'}>
                <g className="eyelid">
                  <path fill="white" d="M-11 0Q-2 -12 10 0Q1 10 -11 0Z"/>
                  <circle fill={ink} cx={pupil*(i?-1:1)} r="3.5"/>
                  <rect x={pupil*(i?-1:1)-1} y="-2" width="2" height="2" fill="white" stroke="none"/>
                  {!trip && <path fill="none" d="M-10 0L-14 -4M-7 -3L-10 -7"/>}
                </g>
              </g>
              {mood==='embarrassed' && <path stroke="#ff6666" d="M-10 11l-2 4M-6 11l-2 4M-2 11l-2 4"/>}
            </g>
          })}
          <path fill="none" d="M86 74L91 89L84 91"/>
          <path stroke={trip ? ink : '#990000'} strokeWidth={trip ? 2 : 3} fill={mood==='happy'?'white':'none'}
            d={'M68 101q16 '+curve+' 31 '+corner+(mood==='happy'?'Q84 123 68 101Z':'')}/>
          {speaking && <g transform={'translate(84 '+(101+curve/2)+')'}>
            <g className="lips">
              <ellipse rx="11" ry="6" fill="#400000"/>
              <path stroke="none" fill="#ff8080" d="M-6 3Q0 -1 6 3Q0 7 -6 3"/>
            </g>
          </g>}
        </g>
      </g>
    </svg>
  )
}
