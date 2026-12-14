// Joint coordinates match the desktop rig. The storefront renders the same wardrobe at rest.
type Cut = 'varsity' | 'parka' | 'wrap' | 'puffer' | 'suit' | 'cape'
type Hat = 'beret' | 'beanie' | 'bucket' | 'phones' | 'visor' | 'cap' | 'halo' | 'bow'
type Look = [string, Cut, Hat, string, string, string, string, string]
export const looks: Record<string, Look> = {
  kibo: ['Moss courier','parka','bucket','#17574e','#c4fb85','#ffbd85','#402841','M51 78Q28 62 46 33L77 53Q105 23 132 52L158 39Q170 66 147 83'],
  pika: ['Citrus track club','varsity','phones','#373457','#fffa82','#ffc354','#612c54','M51 79L32 57L48 55L40 30L78 50L95 29L127 52L164 31L152 70'],
  ignis: ['Sunset downhill','puffer','visor','#a62a46','#ffce74','#ff8568','#5b2345','M49 83Q18 61 57 25Q53 55 81 44L99 12Q119 21 118 45Q155 37 153 21Q179 68 148 83'],
  squirt: ['Lagoon skate','parka','cap','#125ac6','#a5ffef','#89e3fe','#142f69','M53 80Q21 80 36 52Q57 21 85 47Q124 30 145 52Q183 71 148 87'],
  gloom: ['Afterhours DJ','puffer','phones','#462c80','#fa92ed','#c6a3ff','#302052','M48 81L25 58L53 55L48 25L82 51L111 21L124 51L155 30L150 59L178 60L148 84'],
  aura: ['Indigo studio','wrap','beanie','#152a53','#75effd','#9fc8ff','#263355','M50 84Q41 60 52 21L84 46Q95 39 116 46L143 17Q156 48 149 83'],
  psy: ['Lilac orbit','cape','halo','#7746a0','#fcdf97','#ecd0ff','#644595','M51 84Q27 77 31 49Q49 67 64 44Q97 21 131 42Q141 56 170 44Q171 76 148 87'],
  stark: ['Copper runway','suit','visor','#782f39','#ffcc65','#efb08a','#552947','M50 78L39 44L74 51L78 26L109 41L134 25L134 52L167 45L149 80'],
  spidey: ['Midnight messenger','parka','beanie','#20366e','#ff7963','#ffb79b','#4b273d','M48 91Q32 66 55 48L81 54L97 23L121 51L145 41L156 58L149 83'],
  panther: ['Ultraviolet gala','suit','beret','#2a2355','#b9a8ff','#967fce','#241943','M50 82L39 36Q67 34 80 54Q100 46 121 53Q141 32 162 34L149 82'],
  mystic: ['Solar archivist','wrap','halo','#7c273a','#ffdc7b','#ffcb8f','#582946','M48 84Q27 46 51 23L73 51Q77 23 99 17Q124 26 125 51L155 21Q173 55 148 84'],
  thor: ['Frost expedition','cape','beanie','#36588c','#f0faff','#f6d5a0','#343049','M49 79L16 37L49 47L38 27L84 48L112 35L135 44L166 24L154 49L183 38L148 84'],
  hulk: ['Garden heavyweight','varsity','bucket','#342e52','#b6f871','#aeed8b','#215041','M48 86Q12 66 42 41Q62 31 73 51Q122 29 138 46Q161 27 172 57L148 88'],
  merc: ['Ruby racer','suit','cap','#af2844','#fff2c5','#ff927f','#3a1e36','M49 85L36 45L62 53L72 31L98 48L128 28L134 48L159 38L149 87'],
  nova: ['Polar satellite','puffer','halo','#34748a','#e2ffff','#b0f1f5','#133953','M49 86Q14 23 66 48Q91 12 131 46Q175 20 150 86'],
  kuro: ['Ink collector','wrap','beret','#39233d','#ff768c','#f9beb7','#321e37','M47 83Q28 57 36 19Q43 53 75 49L95 37L121 49Q157 48 165 22Q177 59 150 86'],
  draco: ['Amber flight','cape','visor','#754739','#ffe086','#ffa869','#613048','M48 90L20 53L52 60L29 13L80 48L107 23L122 48L170 14L149 60L181 53L149 90'],
  knight: ['Pearl duelist','cape','beret','#283550','#cde1ff','#ecf6ff','#252939','M49 86Q20 38 60 16Q48 63 91 42L114 42Q153 52 141 13Q180 46 149 83'],
  vox: ['Pixel gardener','varsity','cap','#13574a','#8affc6','#8fe9ae','#113f3c','M48 84V48H70V34H91V47H120V26H145V54H157V85'],
  eva: ['Violet circuit','suit','phones','#493584','#cdff67','#bea6ff','#37276c','M49 82L31 21L75 49L102 9L123 50L168 19L150 86'],
  valor: ['Peach parade','wrap','bow','#a42f5d','#fff2c5','#ffe2cb','#853752','M49 85L30 27L82 46Q101 39 123 49L171 26L149 88'],
  slime: ['Mint soda','puffer','bow','#146e83','#ffe673','#92ffdf','#17435c','M46 89Q29 62 64 49Q65 29 84 42Q110 9 125 44Q172 37 152 90'],
  manta: ['Reef glider','cape','visor','#193d88','#83ffea','#84ddfa','#253560','M31 90Q74 44 100 50Q145 41 170 86'],
  shroom: ['Forest post','parka','bucket','#186456','#ffe289','#fff2cd','#a03544','M30 79Q33 14 99 13Q163 13 170 79'],
  comet: ['Meteor club','varsity','halo','#4b3296','#ffe077','#ffe1a3','#a36bdb','M42 80Q44 33 93 35L170 13L154 85'],
  origami: ['Paper flight','wrap','bow','#227d80','#ffbb6b','#fff4dd','#ae4652','M32 71L94 31L165 85'],

}
const ink = '#18162c'
// Each head is cut around the same two eye pivots, so blinks, gaze and speech stay aligned.
const profiles:Record<string,[string,string,number,number]> = {
  kibo:['M54 83Q46 53 74 48Q100 36 126 48Q153 52 146 83Q160 119 100 121Q40 119 54 83Z','M94 45Q36 47 46 11Q82 7 94 45Q110 1 145 14Q135 51 94 45Z',1.1,.96],
  pika:['M48 84L63 56L100 43L140 55L154 92L127 111L96 120L54 104Z','M47 75L13 40L48 48L32 9L78 47ZM152 74L185 32L151 43L170 8L120 44Z',.88,1],
  ignis:['M59 64Q102 32 141 64L150 91L131 104L120 123H80L68 105L46 91Z','M68 61Q19 52 30 6Q45 36 82 39L101 12L120 44Q155 32 168 7Q179 59 133 66Z',1.18,1],
  squirt:['M41 80Q100 21 159 80Q173 120 100 119Q27 120 41 80Z','M51 71Q2 49 24 104L60 98M149 71Q198 49 176 104L140 98',1.25,.9],
  gloom:['M47 97Q48 38 100 41Q155 41 154 94L163 116L131 110L114 126L94 113L68 124L66 112L39 117Z','M35 60L17 19L60 44L93 9L124 41L176 16L164 67Z',.94,.85],
  aura:['M63 52H138L145 91L100 126L54 90Z','M56 70L40 5L80 40L102 25L122 42L151 3L142 75Z',.88,1.06],
  psy:['M63 72C78 30 120 30 137 72Q162 115 100 122Q38 115 63 72Z','M66 48Q4 21 29 81L54 88L37 100L73 107M134 48Q196 21 171 81L146 88L163 100L127 107',1.1,1.02],
  stark:['M57 52L95 34L142 51L149 88L121 117H79L50 88Z','M54 101L33 68L47 27L75 53L92 66L113 43L151 29L168 64L151 98L138 66L103 79L58 66Z',1.15,1.02],
  spidey:['M56 83C56 22 144 22 144 83Q140 118 100 127Q61 118 56 83Z','M48 84Q15 60 31 30L62 53M151 85Q182 59 170 30L138 53',.85,1.1],
  panther:['M54 58L76 47H130L149 81L140 106L100 119L58 106Z','M51 72L25 17L78 45L125 49L174 17L148 80Z',1,.96],
  mystic:['M100 29L151 68L140 100L100 128L60 100L49 68Z','M100 2L115 32L151 19L147 54L184 66L143 98H57L16 66L53 54L49 19L85 32Z',1.13,1.08],
  thor:['M49 78Q100 14 151 78L139 107L117 121H80L58 107Z','M61 97Q17 82 8 39L38 50L18 15L77 54M139 97Q183 82 192 39L163 50L182 15L123 54',1.25,1],
  hulk:['M34 85Q30 44 100 42Q171 43 167 89L150 121L51 121Z','M48 66Q-3 15 66 31L100 9L140 31Q205 19 154 75Z',1.43,1.09],
  merc:['M53 51L143 54L145 104L116 120L68 116L51 95Z','M44 90L32 56L76 24L123 35L158 9L147 44L177 39L157 82Z',.96,1.03],
  nova:['M45 81A55 49 0 1 1 155 81A55 49 0 1 1 45 81','M45 102H27V59H46M154 58H173V102H154',1.26,.93],
  kuro:['M47 62L88 38L141 48L150 89L120 112L96 122L52 97Z','M39 86L12 57L35 56L19 27L68 48L135 47L181 13L169 43L187 45L151 82Z',.88,1],
  draco:['M47 82L74 41H128L153 82L125 118L100 127L75 118Z','M50 88L7 57L48 63L29 8L85 44L115 44L171 8L152 63L193 57L150 88Z',1.25,1.05],
  knight:['M59 54Q100 35 141 54V96L100 125L59 96Z','M62 76Q13 33 60 3Q46 49 98 34Q151 50 143 3Q184 31 139 76Z',1,1.08],
  vox:['M42 47H158V107H142V119H58V107H42Z','M43 66V21H68V40H125V17H150V65Z',1.29,.97],
  eva:['M40 60L100 32L160 60L134 108L100 122L66 108Z','M29 76L13 10L63 56L100 3L138 56L184 10L169 84Z',1.15,1.1],
  valor:['M43 84L64 51L100 44L136 51L157 84L100 126Z','M58 79L24 8L88 47L117 47L174 7L143 83Z',.9,1.04],
  slime:['M29 99Q33 75 62 72Q68 23 100 42Q145 44 143 75Q196 103 142 119Q18 141 29 99Z','M57 55L43 19L83 31L101 6L118 34L155 17L141 60Z',1.3,.83],
  manta:['M16 72Q37 87 67 52Q100 22 133 52Q165 85 184 72Q170 101 100 120Q28 104 16 72Z','M38 86L8 30Q41 61 75 49L100 22L125 49Q159 61 192 30L162 86Z',1.1,.85],
  shroom:['M63 47H137L144 103Q139 122 100 120Q54 124 56 100Z','M18 71C32 -15 165 -15 182 71Z',.98,.95],
  comet:['M53 77L74 51L93 45L135 55Q162 118 100 118Q50 118 53 77Z','M47 92L8 64L72 51L96 6L113 49L195 10L148 68L175 100L123 95L92 129Z',.78,.87],
  origami:['M44 68L100 30L158 68L132 101L99 122L68 101Z','M55 94L6 14L87 54L100 12L121 55L194 14L141 97Z',.9,1.06]
}
const identity = new Map(Object.entries(looks).map(([key,value])=>[value,key]))
export function Portrait({ look, goggles }: { look: Look; goggles: boolean }) {
  const [, , hat, cloth, trim, skin, hair] = look
  const id=identity.get(look)!
  const [face,crest]=profiles[id]
  const cut = look[1]
  const fringe = {
    parka:'M52 82Q41 44 96 42Q157 38 148 85L132 67L123 74L108 60Q92 77 70 75L80 62Z',
    puffer:'M51 88Q36 49 74 50Q91 32 112 44Q153 37 149 93Q142 75 123 73Q110 62 91 70Q60 63 51 88Z',
    wrap:'M50 89Q40 37 100 40Q163 41 146 94L129 61Q110 75 81 77L96 62L62 78Z',
    suit:'M52 83Q41 39 101 42Q151 39 149 84L122 67L132 76Q101 72 85 60L65 70Z',
    cape:'M51 100Q29 40 100 39Q170 42 148 102L133 68L117 72L100 58L90 74L68 65Z',
    varsity:'M51 86Q44 41 98 41Q153 40 149 93L131 69L116 73L110 66L93 76L96 67L76 75L63 68Z'
  }[cut]
  return <g stroke={ink} strokeWidth="3.5" strokeLinejoin="round">
    <path fill={trim} d={crest}/>
    <path fill={skin} d={face}/>
    {['spidey','kuro','panther','mystic','valor','merc','aura'].includes(id)&&<path fill={hair} d={fringe}/>}
    {id==='shroom'&&<g fill={hair}><path d={crest}/><g fill={trim} stroke="none"><circle cx="60" cy="47" r="12"/><circle cx="111" cy="28" r="16"/><circle cx="141" cy="53" r="8"/></g></g>}
    {id==='nova'&&<ellipse cx="100" cy="79" rx="56" ry="49" fill="none" stroke={cloth} strokeWidth="9"/>}
    {id==='vox'&&<path d="M49 72H86V79H49ZM115 72H151V79H115Z" stroke="none" fill={hair}/>}
    {['ignis','draco','aura','valor','panther'].includes(id)&&<path d="M76 100Q100 82 124 100L100 116Z" fill="#fff3cf" stroke="none"/>}
    {id==='origami'&&<path d="M100 39L100 110L65 71ZM100 39L136 72L100 68Z" fill={trim} stroke="none"/>}
    {id==='kibo'&&<path d="M100 61Q120 23 153 29Q144 68 100 61Z" fill={cloth}/>}
    <g fill="#ed5475" stroke="none" opacity=".5"><ellipse cx="66" cy="96" rx="7" ry="4"/><ellipse cx="134" cy="96" rx="7" ry="4"/></g>
    <g fill={cloth}>
      {hat==='beret' && <path d="M48 57Q31 30 86 25L86 18L96 16L98 24Q147 18 151 45L139 55Q89 43 48 57Z"/>}
      {hat==='beanie' && <><circle cx="107" cy="22" r="12" fill={trim}/><path d="M53 54Q57 22 101 23Q144 23 147 54Z"/><rect x="49" y="45" width="102" height="17" rx="8"/><path stroke={trim} d="M61 50H94M111 50H130"/></>}
      {hat==='bucket' && id!=='shroom' && id!=='kibo' && <><path d="M43 66L63 30Q98 18 137 30L157 66Q101 52 43 66Z"/><path d="M56 45Q100 35 145 45" stroke={trim} fill="none" strokeWidth="6"/></>}
      {hat==='phones' && <><path d="M47 80C38 7 162 7 153 80" stroke={cloth} strokeWidth="10" fill="none"/>{[39,143].map(x=><rect key={x} x={x} y="65" width="18" height="34" rx="9" fill={trim}/>)}</>}
      {hat==='cap' && <><path d="M50 54Q57 10 116 29Q141 34 142 58Z"/><path fill={trim} d="M72 52Q145 45 169 64L125 64Z"/></>}
      {hat==='halo' && <ellipse cx="100" cy="27" rx="53" ry="13" transform="rotate(-11 100 27)" fill="none" stroke={trim} strokeWidth="6"/>}
      {hat==='bow' && <><path d="M126 45Q144 7 158 33L153 62L129 49L104 57L96 27Q110 20 126 45Z"/><circle cx="126" cy="45" r="9" fill={trim}/></>}
      {(hat==='visor'||goggles) && <><path d="M53 47Q100 39 147 47L140 65L107 65L100 60L93 65H60Z"/><path stroke={trim} strokeWidth="5" d="M69 59L77 50M80 59L88 50M119 59L127 50"/></>}
    </g>
     {cut==='suit' ? <g stroke={hair} fill="none" strokeWidth="2.5"><circle cx="83" cy="85" r="14"/><circle cx="117" cy="85" r="14"/><path d="M97 84Q100 80 103 84"/></g>
      : cut==='wrap' ? <g fill={trim} strokeWidth="2"><path d="M56 92L49 108L56 117L63 108Z"/><path d="M144 92L137 108L144 117L151 108Z"/></g>
      : cut==='puffer' ? <path d="M62 93L73 100M127 100L138 93" stroke={trim} strokeWidth="5"/>
      : cut==='cape' ? <path d="M100 58L106 68L100 78L94 68Z" fill={trim} strokeWidth="2"/>
      : <path fill={trim} strokeWidth="2" d="M141 88L145 96L152 99L145 102L141 110L137 102L131 99L137 96Z"/>}
  </g>
}
export function Garment({look, dye}: {look: Look; dye?: string}) {
  const [,cut,,base,trim,,hair]=look
  const [,,width,height]=profiles[identity.get(look)!]
  return <g transform={"translate(100 138) scale("+width+" "+height+") translate(-100 -138)"} stroke={ink} strokeLinejoin="round" strokeWidth="3">
    {cut==='cape' && <path d="M74 113L45 174L102 159L150 175L126 114Z" fill={hair}/>}
    <path d={cut==='wrap'?'M72 111H128L136 168L105 165L99 153L94 165L64 168Z':'M73 111H127L132 154Q129 165 118 165H82Q71 165 68 154Z'} fill={dye||base}/>
    {cut==='puffer' && <path d="M73 126H127M71 140H129M72 153H128M100 118V164" fill="none" stroke={hair} strokeWidth="5"/>}
    {cut==='suit' && <><path d="M81 114L100 153L119 114Z" fill="#fff6e1"/><path d="M96 118L104 118L106 134L100 145L94 134Z" fill={trim}/><path d="M80 146H90M110 146H120" stroke={trim}/></>}
    {cut==='wrap' && <><path d="M83 114L112 141M119 114L86 148" stroke={trim} strokeWidth="7"/><path fill={hair} d="M70 139H130V151H70Z"/><path d="M108 144L121 158" stroke={trim} strokeWidth="5"/></>}
    {cut==='parka' && <><path d="M78 114L123 153" stroke={ink} strokeWidth="7"/><rect x="91" y="128" width="29" height="20" rx="5" fill={trim} transform="rotate(18 105 138)"/><path d="M99 133L115 138"/></>}
    {cut==='varsity' && <><path d="M99 116V159M73 154H128M74 160H126" stroke={trim}/><path d="M109 126L115 132L120 126L114 141Z" fill={trim} stroke="none"/></>}
    {cut==='cape' && <><path d="M71 114L100 137L129 114L131 127L100 146L69 127Z" fill={trim}/><circle cx="100" cy="138" r="7" fill={hair}/></>}
    <path d="M77 121L75 135" stroke="white" opacity=".35" strokeLinecap="round"/>
  </g>
}
