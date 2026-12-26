// رسومات الكروت، رسمة لكل قسم
const svg = (body) =>
  `<svg aria-hidden="true" viewBox="0 0 390 460" preserveAspectRatio="xMidYMax slice">${body}</svg>`;

export const SCENES = {
  sport: {
    ground: "#12290a", top: "#12290a", accent: "#d8f57e",
    art: svg(`<rect width="390" height="500" fill="#a9dc3f"/>
<circle cx="195" cy="232" r="196" fill="#b9e657"/>
<circle cx="195" cy="232" r="142" fill="#cbf078"/>
<path d="M0 330C90 300 300 300 390 330V500H0z" fill="#4f9a2b"/>
<path d="M0 330C90 300 300 300 390 330V352C300 322 90 322 0 352z" fill="#5fae35"/>
<path d="M0 380C100 352 290 352 390 380V406C290 378 100 378 0 406z" fill="#5fae35"/>
<path d="M36 336V196H354V336" fill="none" stroke="#fffdf2" stroke-width="9" stroke-linejoin="round"/>
<path d="M62 200V322M88 200V318M114 200V314M140 200V312M250 200V312M276 200V314M302 200V318M328 200V322M40 222H350M40 248H350M40 274H350M40 300H350" stroke="#fffdf2" stroke-width="1.6" opacity=".6"/>
<ellipse cx="195" cy="398" rx="78" ry="11" fill="#2c6416"/>
<circle cx="195" cy="318" r="76" fill="#fffdf2"/>
<path d="M195 284L226 306L214 342H176L164 306z" fill="#12290a"/>
<path d="M195 284V256M226 306L254 296M214 342L232 366M176 342L158 366M164 306L136 296" stroke="#12290a" stroke-width="5"/>
<path d="M172 246C186 241 204 241 218 246L195 258zM266 284C272 300 272 320 267 336L252 298zM246 374C234 385 220 391 206 393L230 364zM144 374C156 385 170 391 184 393L160 364zM124 284C118 300 118 320 123 336L138 298z" fill="#12290a"/>
<path d="M0 420C100 398 200 432 290 414C330 406 366 410 390 404V500H0z" fill="#12290a"/>`),
  },
  egypt: {
    ground: "#451705", top: "#451705", accent: "#ffc658",
    art: svg(`<rect width="390" height="500" fill="#ffb52e"/>
<circle cx="118" cy="238" r="150" fill="#ffc658"/>
<circle cx="118" cy="238" r="104" fill="#ffd987"/>
<circle cx="118" cy="238" r="62" fill="#fff4d6"/>
<path d="M262 178L78 424H262z" fill="#d9691e"/>
<path d="M262 178L446 424H262z" fill="#93390f"/>
<path d="M232 218H262M202 258H262M172 298H262M142 338H262M112 378H262" stroke="#b9530f" stroke-width="3"/>
<path d="M262 218H292M262 258H322M262 298H352M262 338H382M262 378H390" stroke="#74290a" stroke-width="3"/>
<path d="M96 300L-6 430H96z" fill="#c25716"/>
<path d="M96 300L198 430H96z" fill="#7d2e0c"/>
<path d="M0 404C70 380 140 420 220 402C290 386 340 398 390 384V500H0z" fill="#6a2509"/>
<path d="M0 452C90 420 180 462 270 440C320 428 360 432 390 426V500H0z" fill="#451705"/>`),
  },
  economy: {
    ground: "#071f4d", top: "#ffffff", accent: "#ffc433",
    art: svg(`<rect width="390" height="500" fill="#2f7bf0"/>
<g transform="translate(0 56)"><path d="M0 150H390M0 220H390M0 290H390M0 360H390" stroke="#5b99f7" stroke-width="2"/>
<path d="M-10 356L58 300L112 332L186 226L244 262L318 150L400 172V500H-10z" fill="#1c5fd0"/>
<path d="M-10 356L58 300L112 332L186 226L244 262L318 150" fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="318" cy="150" r="15" fill="#ffffff"/>
<circle cx="318" cy="150" r="7" fill="#2f7bf0"/></g>
<path d="M0 440H390V500H0z" fill="#071f4d"/>
<g>
<path d="M56 392L76 366H176L196 392z" fill="#ffe08a"/><path d="M56 392H196L206 440H46z" fill="#f7b51d"/>
<path d="M206 392L226 366H326L346 392z" fill="#ffe08a"/><path d="M206 392H346L356 440H196z" fill="#f0a80f"/>
<path d="M131 318L151 292H251L271 318z" fill="#fff0bd"/><path d="M131 318H271L281 366H121z" fill="#ffc433"/>
<path d="M176 334H226V350H176z" fill="#d98e06"/><path d="M101 408H151V424H101z" fill="#cf8504"/><path d="M251 408H301V424H251z" fill="#cf8504"/>
</g>`),
  },
  war: {
    ground: "#390803", top: "#ffffff", accent: "#ffb08f",
    art: svg(`<rect width="390" height="500" fill="#e2452a"/>
<circle cx="195" cy="330" r="212" fill="#ea5c3c"/>
<circle cx="195" cy="330" r="156" fill="#f47c55"/>
<circle cx="195" cy="330" r="100" fill="#ffd9b8"/>
<path d="M0 340H34V296H78V352H104V318H150V372H186V336H232V380H262V306H304V346H338V284H390V500H0z" fill="#a32a15"/>
<path d="M0 398H34V362H92V410H122V322H134V300H138V322H176V346L190 334L198 352L212 340V398H242V368L262 350L282 368V404H306V288H352V398H390V500H0z" fill="#560f06"/>
<path d="M46 376h10v14h-10zM70 376h10v14h-10zM134 338h9v13h-9zM154 338h9v13h-9zM134 364h9v13h-9zM256 376h11v14h-11zM318 306h9v13h-9zM334 306h9v13h-9zM334 332h9v13h-9z" fill="#ffd9b8"/>
<path d="M0 432C100 418 260 440 390 424V500H0z" fill="#390803"/>`),
  },
  us: {
    ground: "#04312a", top: "#ffffff", accent: "#8ff0d8",
    art: svg(`<rect width="390" height="500" fill="#19a38d"/>
<circle cx="288" cy="150" r="118" fill="#2fb49e"/>
<circle cx="288" cy="150" r="74" fill="#e9fff6"/>
<path d="M0 300H30V250H70V214H78V190H86V214H94V250H112V322H140V270H176V340H210V286H250V244H292V310H322V262H356V330H390V500H0z" fill="#0f7f6e"/>
<path d="M0 372H26V330H60V366H92V300H104V246H112V216H118V168H122V216H128V246H136V300H148V362H178V318H222V376H252V338H262V326H292V338H302V384H332V348H372V390H390V500H0z" fill="#08493f"/>
<path d="M38 344h7v11h-7zM38 362h7v11h-7zM112 262h6v12h-6zM122 262h6v12h-6zM112 286h6v12h-6zM122 286h6v12h-6zM190 334h8v12h-8zM206 334h8v12h-8zM190 356h8v12h-8zM270 346h7v11h-7zM284 346h7v11h-7zM346 362h8v12h-8z" fill="#ffe08a"/>
<path d="M0 424C80 412 150 432 230 420C300 410 350 420 390 414V500H0z" fill="#04312a"/>`),
  },
  world: {
    ground: "#16263a", top: "#ffffff", accent: "#c9dcf2",
    art: svg(`<rect width="390" height="500" fill="#3f5f8a"/>
<path d="M52 92h4v4h-4zM120 48h5v5h-5zM332 74h5v5h-5zM286 128h4v4h-4zM30 214h5v5h-5zM360 236h4v4h-4zM84 160h3v3h-3zM214 64h3v3h-3z" fill="#fff"/>
<circle cx="195" cy="392" r="236" fill="#4d709f"/>
<circle cx="195" cy="392" r="196" fill="#8fb8e6"/>
<path d="M66 300C92 262 128 236 164 226C176 244 158 258 150 276C164 288 156 312 132 316C118 330 124 352 104 356C84 346 70 326 66 300z" fill="#e8f2dc"/>
<path d="M206 214C250 208 304 232 340 270C352 292 332 300 314 292C300 306 284 300 270 310C278 330 268 362 246 378C228 366 226 340 212 324C192 318 188 292 204 280C222 272 212 246 200 236z" fill="#e8f2dc"/>
<path d="M60 392C76 380 104 384 116 404C122 430 104 460 84 470H40z" fill="#e8f2dc"/>
<path d="M0 420C90 396 190 440 280 414C330 402 366 410 390 404V500H0z" fill="#16263a"/>`),
  },
  arab: {
    ground: "#33081d", top: "#ffffff", accent: "#ff9acb",
    art: svg(`<rect width="390" height="500" fill="#b8457f"/>
<circle cx="276" cy="148" r="96" fill="#c65a90"/>
<path d="M300 88A66 66 0 1 0 336 178A54 54 0 1 1 300 88z" fill="#ffe3ef"/>
<path d="M0 352C70 306 132 342 196 326C268 308 318 336 390 298V500H0z" fill="#93305f"/>
<path d="M0 400C84 356 168 400 236 384C300 370 344 388 390 366V500H0z" fill="#6e1f45"/>
<path d="M150 392V318H162V304C162 282 178 268 196 262V250H200V262C218 268 234 282 234 304V318H246V392H212V350A14 14 0 0 0 184 350V392z" fill="#4a1230"/>
<path d="M268 392V268H262V260H268V240L275 222L282 240V260H288V268H282V392z" fill="#4a1230"/>
<path d="M74 430C80 384 78 342 66 306L74 304C88 342 90 386 86 430z" fill="#38091f"/>
<path d="M70 306C52 288 30 288 14 304C34 300 52 304 70 306zM70 306C60 280 42 270 24 272C44 278 58 290 70 306zM70 306C72 280 88 266 108 268C90 276 80 290 70 306zM70 306C88 290 110 292 124 308C106 302 88 302 70 306zM70 306C50 306 36 318 32 336C44 322 56 312 70 306zM70 306C88 308 102 320 104 340C94 324 84 314 70 306z" fill="#38091f"/>
<path d="M0 436C100 408 220 446 300 428C340 420 366 424 390 418V500H0z" fill="#33081d"/>`),
  },
  europe: {
    ground: "#151046", top: "#ffffff", accent: "#c9c1ff",
    art: svg(`<rect width="390" height="500" fill="#6a5ee0"/>
<circle cx="96" cy="150" r="104" fill="#7b70e8"/>
<circle cx="96" cy="150" r="64" fill="#f1eeff"/>
<path d="M0 330L30 300L60 330V300L92 268L124 300V326L150 298L176 326V286L206 256L236 286V330L264 304L292 330V290L326 258L360 290V320L390 296V500H0z" fill="#4b3fb8"/>
<path d="M262 400V206H256V196H264V150L282 112L300 150V196H308V206H302V400z" fill="#2c2284"/>
<circle cx="282" cy="178" r="13" fill="#ffe08a"/>
<path d="M282 169V178L288 182" stroke="#2c2284" stroke-width="3" fill="none"/>
<path d="M0 400V356L24 330L48 356V340L78 308L108 340V362L132 338L156 362V336L190 300L224 336V400zM314 400V348L344 316L374 348V360H390V400z" fill="#2c2284"/>
<path d="M18 362h10v16h-10zM66 346h10v16h-10zM84 346h10v16h-10zM127 370h10v16h-10zM176 342h11v17h-11zM196 342h11v17h-11zM332 354h10v16h-10zM350 354h10v16h-10z" fill="#ffe08a"/>
<path d="M0 396H390V430H352A34 28 0 0 0 284 430H232A34 28 0 0 0 164 430H112A34 28 0 0 0 44 430H0z" fill="#1d1562"/>
<path d="M0 430H390V500H0z" fill="#151046"/>`),
  },
};
