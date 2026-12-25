// رسومات الكروت، رسمة لكل قسم
const svg = (body) =>
  `<svg aria-hidden="true" viewBox="0 0 390 460" preserveAspectRatio="xMidYMax slice">${body}</svg>`;

export const SCENES = {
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
<path d="M0 398H40V372H86L96 360L106 372V410H140V390H168C168 366 184 350 204 346V332H208V346C228 350 244 366 244 390H262V412H286V270H282V262H288L296 236L304 262H310V270H306V412H330V378H390V500H0z" fill="#560f06"/>
<path d="M14 392h8v12h-8zM54 390h9v13h-9zM70 390h9v13h-9zM344 396h9v13h-9zM364 396h9v13h-9zM201 398h10v16h-10z" fill="#ffd9b8"/>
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
};
