/* i18n.js - ALL user-visible text lives in DICT below (English + Spanish). */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});

  var DICT = {
    en: {
      // ---- shared / landing ----
      title: 'One Ship, Many Hands',
      langBtn: 'Español',
      landingTagline: 'A chaotic 5-minute party game for 2-6 friends in one room.',
      hostGame: 'Host a game (TV / laptop)',
      joinGame: 'Join a game (phone)',

      // ---- host: room ----
      tagline: 'Grab your phone. Scan the code. Panic together.',
      roomCode: 'ROOM CODE',
      joinAt: 'Or open {url} and type the code',
      connectingBroker: 'Raising the anchor…',
      brokerReconnecting: 'Lost the matchmaker. Reconnecting…',
      brokerError: "Can't reach the matchmaking server. Check the internet connection.",
      peerMissing: 'PeerJS did not load. Check the internet connection.',
      retry: 'Retry',
      offlineDebug: 'Offline: bots only (debug)',
      soundHint: '🔇 Tap the screen to enable sound',

      // ---- host: crew ----
      crewCount: 'Crew {n}/{max}',
      emptySeat: 'Empty seat',
      reconnecting: 'Reconnecting…',
      remove: 'Remove',
      start: 'START!',
      needMore: 'Need {n}+ players',
      layoutTitle: 'With {n} players',
      layout2: 'Everyone holds two stations (split screen)',
      layout3: 'One player holds two stations',
      layout4: 'One station each',
      layout5: 'One station each, plus Carpenter',
      layout6: 'One station each, plus Carpenter and Lookout',
      st_steering: 'Helm',
      st_shields: 'Shields',
      st_cannon: 'Cannon',
      st_engine: 'Powder',
      st_repair: 'Carpenter',
      st_radar: 'Lookout',
      stage1Done: 'Lobby works! The ship arrives in Stage 2.',

      // ---- host: debug ----
      dbgTitle: 'DEBUG',
      dbgAddBot: '+ Bot',
      dbgRemoveBot: '− Bot',
      dbgFill: 'Fill to {n}',
      dbgSpamOn: 'Bots press test: ON',
      dbgSpamOff: 'Bots press test: OFF',
      dbgPhoneTab: 'Open a phone tab',
      dbgHint: 'Click a bot to drop / rejoin it',
      dbgDropped: 'dropped',

      // ---- phone ----
      enterCode: 'Enter the room code',
      go: 'JOIN',
      connecting: 'Connecting…',
      cancel: 'Cancel',
      noRoom: 'Room not found. Check the code.',
      codeShort: 'The code has 4 letters.',
      yourName: 'Your name',
      pickColor: 'Pick your color',
      pickLook: 'Make your character', lookHat: 'Hat', lookFace: 'Face', lookAcc: 'Extra', lookBody: 'Body',
      lookHat_0: 'None', lookHat_1: 'Pirate hat', lookHat_2: 'Bandana', lookHat_3: 'Captain', lookHat_4: 'Crown', lookHat_5: 'Chef', lookHat_6: 'Top hat', lookHat_7: 'Party hat',
      lookFace_0: 'Googly', lookFace_1: 'Happy', lookFace_2: 'Grumpy', lookFace_3: 'Eyepatch', lookFace_4: 'Shades', lookFace_5: 'Shocked',
      lookAcc_0: 'None', lookAcc_1: 'Beard', lookAcc_2: 'Mustache', lookAcc_3: 'Earring', lookAcc_4: 'Scar', lookAcc_5: 'Parrot',
      lookBody_0: 'Blobby', lookBody_1: 'Round', lookBody_2: 'Square', lookBody_3: 'Pointy',
      imIn: "I'M IN!",
      nameRequired: 'Type a name first.',
      colorTaken: 'Someone just took that color!',
      pickColorFirst: 'Pick a color first.',
      roomFull: 'The ship is full (max {max}).',
      alreadyStarted: 'The game already started.',
      waitingHost: 'Waiting for the game to start…',
      testButton: 'TEST ME',
      testHint: 'Press it. Your face should jump on the big screen.',
      pressedN: 'Pressed {n}×',
      signal: 'Signal: {ms} ms',
      awake: 'Screen stays on',
      awakeNo: "Can't keep the screen awake. Turn off auto-lock.",
      lostConn: 'Lost connection. Reconnecting…',
      kicked: 'You were removed from the crew.',
      leave: 'Leave',
      seatLabel: 'Seat {n}',

      // ---- game: host ----
      briefTitle: 'Get ready!',
      briefHint: 'Read the tip on your phone. Shouting is encouraged.',
      go: 'GO!',
      hudHull: 'HULL',
      hudScore: 'SCORE',
      hudWave: 'WAVE {n}/{max}',
      autopilot: 'AUTOPILOT',
      overheated: 'OVERHEATED!',
      resWin: 'WAVE SURVIVED!',
      resLose: 'THE SHIP SANK!',
      resSmashed: 'Rocks smashed: {n}',
      resHits: 'Hits taken: {n}',
      resScore: 'Score: {n}',
      again: 'Again!',
      // ---- stage 4: boss, events, secret agendas ----
      modeTitle: 'Game mode',
      mode_crew: 'Crew', modeDesc_crew: 'Everybody wins or sinks together.',
      mode_agendas: 'Secret Agendas', modeDesc_agendas: 'Each of you gets a private goal. Survive, then the most points wins.',
      resWinBoss: 'KRAKEN SUNK!', hudBoss: 'KRAKEN', hudNoPower: 'NO POWER!', bossIncoming: 'THE KRAKEN RISES! Sink it to win!',
      evSwap: '{name}: your controls are SWAPPED!', evCat: 'A cat is sitting on {name}\'s phone!',
      evCut: 'POWER CUT! Shields down, no pumping!', evHq: 'HQ is sending orders… obey? 🤔',
      evHqFell: '{name} fell for the fake HQ order!', evHqOk: 'Nobody listens to HQ. +50',
      evSwapPhone: 'CONTROLS SWAPPED!', evCutPhone: 'POWER CUT', evCatPhone: 'Tap the cat to shoo it!',
      evHqHead: 'HQ ORDER', hq_hold: 'Hold your fire!', hq_left: 'Steer hard to the left!',
      hq_down: 'Point the shield down!', hq_rest: 'Stop pumping, rest!',
      agSecret: 'Secret goal', agTap: 'Tap to hide. Tap the target to see it again.', agYour: 'Your secret goal',
      agDone: 'Done!', agFailed: 'Missed it', agPts: '{n} pts', agRank: 'Place #{n}', agYouWon: 'You win the Agendas!',
      agWinner: 'Agenda points + guesses', agSunk: 'The ship sank, so nobody wins. Here were the goals:',
      guessTitle: 'Who wanted what?', guessHint: 'Guess each other\'s secret goal on your phone!',
      guessPhone: 'Pick the goal you think each player had. +50 for each right guess.',
      ag_hits3: 'Let 3 rocks hit the ship while you hold the Helm',
      ag_bossKill: 'Be on the Cannon when the Kraken dies',
      ag_shots45: 'Fire 45 cannonballs',
      ag_blocks8: 'Block 8 enemy cannonballs with the Shields',
      ag_pumps150: 'Pump the Powder 150 times',
      ag_perfect4: 'Land 4 perfect repairs',
      ag_clean2: 'Hold the Helm for 2 waves without a single hit',
      ag_variety4: 'Man 4 different stations',
      ag_lowHull: 'Finish with the hull under 50%',
      ag_highHull: 'Finish with the hull over 80%',
      ag_skiffs3: 'Sink 3 ghost skiffs with the Cannon',
      ag_overheat2: 'Overheat the Cannon twice',
      toLobby: 'Lobby',
      popBoom1: 'POW!', popBoom2: 'BAM!', popBoom3: 'BOOM!',
      popHit1: 'CRASH!', popHit2: 'OUCH!', popHot: 'HOT!!',
      dbgHurt: 'Hull −20',
      dbgWin: 'Win now',

      // ---- game: phone ----
      tut_steering: 'Drag your finger left and right to steer around the rocks. Look at the big screen and shout!',
      tut_cannon: 'Tap where you want to shoot. Drag to aim. Shoot too much and it overheats!',
      skip: 'Skip',
      steerHint: '◀ DRAG TO STEER ▶',
      cannonHint: 'TAP TO SHOOT',
      endWin: 'SURVIVED!',
      endLose: 'SHIP SUNK!',
      lookAtTv: 'Look at the big screen.',
      endScore: 'Score: {n}',

      // ---- stage 3: host ----
      hudPower: 'POWDER',
      popBlock: 'BLOCK!', popDrone: 'INCOMING!', popFix: 'FIXED +{n}', popNoPower: 'NO POWDER!',
      waveClear: 'WAVE {n} CLEARED!',
      swapTitle: 'SWAP STATIONS!',
      swapIn: 'Swapping in {n}…',
      waveGo: 'WAVE {n}',
      resWaves: 'Waves survived: {n}/{max}',
      dbgSkip: 'Skip wave',
      dbgWave8: 'Wave 8',
      dbgPlayOff: 'Bots play: OFF',
      dbgPlaySloppy: 'Bots play: SLOPPY',
      dbgPlayGood: 'Bots play: GOOD',

      // ---- stage 3: phone ----
      tut_shields: 'Drag around the dial to point the shield at incoming cannonballs. Shields use powder!',
      tut_engine: 'Tap LEFT, RIGHT, LEFT, RIGHT as fast as you can. You roll the powder everyone else needs!',
      tut_repair: 'HOLD the button and let go when the ring is in the green. Perfect timing mends the hull!',
      tut_radar: 'Only YOU can see the hidden reefs. Shout where they are: left, right, which column!',
      shieldHint: 'DRAG TO AIM THE SHIELD',
      engineHint: 'ALTERNATE LEFT / RIGHT!',
      repairHint: 'HOLD, RELEASE IN THE GREEN',
      radarHint: 'SHOUT WHAT YOU SEE!',
      nextTitle: 'NEXT STATIONS',
      powerLbl: 'POWDER',
      hullLbl: 'HULL',
      holdBtn: 'HOLD',
      repPerfect: 'PERFECT!', repOk: 'OK', repSnap: 'SNAP!',
      radarClear: 'ALL CLEAR',
      colLbl: 'COLUMN {n}'
    },

    es: {
      title: 'Un barco, muchas manos',
      langBtn: 'English',
      landingTagline: 'Un caótico juego de 5 minutos para 2-6 amigos en la misma sala.',
      hostGame: 'Crear partida (tele / portátil)',
      joinGame: 'Unirse a una partida (móvil)',

      tagline: 'Coge el móvil. Escanea el código. Entrad en pánico juntos.',
      roomCode: 'CÓDIGO DE SALA',
      joinAt: 'O abre {url} y escribe el código',
      connectingBroker: 'Levando anclas…',
      brokerReconnecting: 'Se perdió el servidor de salas. Reconectando…',
      brokerError: 'No hay conexión con el servidor de salas. Revisa internet.',
      peerMissing: 'No se cargó PeerJS. Revisa la conexión a internet.',
      retry: 'Reintentar',
      offlineDebug: 'Sin conexión: solo bots (depuración)',
      soundHint: '🔇 Toca la pantalla para activar el sonido',

      crewCount: 'Tripulación {n}/{max}',
      emptySeat: 'Asiento libre',
      reconnecting: 'Reconectando…',
      remove: 'Quitar',
      start: '¡EMPEZAR!',
      needMore: 'Faltan jugadores (mín. {n})',
      layoutTitle: 'Reparto con {n} jugadores',
      layout2: 'Cada uno lleva dos puestos (pantalla dividida)',
      layout3: 'Uno de vosotros lleva dos puestos',
      layout4: 'Un puesto para cada uno',
      layout5: 'Un puesto para cada uno, más Carpintero',
      layout6: 'Un puesto para cada uno, más Carpintero y Vigía',
      st_steering: 'Timón',
      st_shields: 'Escudos',
      st_cannon: 'Cañón',
      st_engine: 'Pólvora',
      st_repair: 'Carpintero',
      st_radar: 'Vigía',
      stage1Done: '¡La sala funciona! La nave llega en la Etapa 2.',

      dbgTitle: 'DEPURACIÓN',
      dbgAddBot: '+ Bot',
      dbgRemoveBot: '− Bot',
      dbgFill: 'Llenar hasta {n}',
      dbgSpamOn: 'Bots pulsan el test: SÍ',
      dbgSpamOff: 'Bots pulsan el test: NO',
      dbgPhoneTab: 'Abrir pestaña de móvil',
      dbgHint: 'Pulsa un bot para desconectarlo / reconectarlo',
      dbgDropped: 'caído',

      enterCode: 'Escribe el código de sala',
      go: 'ENTRAR',
      connecting: 'Conectando…',
      cancel: 'Cancelar',
      noRoom: 'Sala no encontrada. Revisa el código.',
      codeShort: 'El código tiene 4 letras.',
      yourName: 'Tu nombre',
      pickColor: 'Elige tu color',
      pickLook: 'Crea tu personaje', lookHat: 'Sombrero', lookFace: 'Cara', lookAcc: 'Extra', lookBody: 'Cuerpo',
      lookHat_0: 'Nada', lookHat_1: 'Sombrero pirata', lookHat_2: 'Pañuelo', lookHat_3: 'Capitán', lookHat_4: 'Corona', lookHat_5: 'Cocinero', lookHat_6: 'Chistera', lookHat_7: 'Gorro de fiesta',
      lookFace_0: 'Ojos locos', lookFace_1: 'Feliz', lookFace_2: 'Gruñón', lookFace_3: 'Parche', lookFace_4: 'Gafas', lookFace_5: 'Asustado',
      lookAcc_0: 'Nada', lookAcc_1: 'Barba', lookAcc_2: 'Bigote', lookAcc_3: 'Pendiente', lookAcc_4: 'Cicatriz', lookAcc_5: 'Loro',
      lookBody_0: 'Blandito', lookBody_1: 'Redondo', lookBody_2: 'Cuadrado', lookBody_3: 'Puntiagudo',
      imIn: '¡DENTRO!',
      nameRequired: 'Escribe un nombre primero.',
      colorTaken: '¡Alguien acaba de coger ese color!',
      pickColorFirst: 'Elige un color primero.',
      roomFull: 'El barco está lleno (máx. {max}).',
      alreadyStarted: 'La partida ya ha empezado.',
      waitingHost: 'Esperando a que empiece la partida…',
      testButton: 'PRUÉBAME',
      testHint: 'Púlsalo. Tu cara debería saltar en la pantalla grande.',
      pressedN: 'Pulsado {n}×',
      signal: 'Señal: {ms} ms',
      awake: 'La pantalla no se apaga',
      awakeNo: 'No puedo mantener la pantalla encendida. Desactiva el bloqueo automático.',
      lostConn: 'Conexión perdida. Reconectando…',
      kicked: 'Te han sacado de la tripulación.',
      leave: 'Salir',
      seatLabel: 'Asiento {n}',

      briefTitle: '¡Preparaos!',
      briefHint: 'Leed el consejo en vuestro móvil. Se permite gritar.',
      go: '¡YA!',
      hudHull: 'CASCO',
      hudScore: 'PUNTOS',
      hudWave: 'OLEADA {n}/{max}',
      autopilot: 'PILOTO AUTO',
      overheated: '¡SOBRECALENTADO!',
      resWin: '¡OLEADA SUPERADA!',
      resLose: '¡EL BARCO SE HUNDIÓ!',
      resSmashed: 'Rocas destruidas: {n}',
      resHits: 'Golpes recibidos: {n}',
      resScore: 'Puntos: {n}',
      again: '¡Otra vez!',
      // ---- etapa 4: jefe, eventos, agendas secretas ----
      modeTitle: 'Modo de juego',
      mode_crew: 'Tripulación', modeDesc_crew: 'Todos ganan o se hunden juntos.',
      mode_agendas: 'Agendas secretas', modeDesc_agendas: 'Cada uno tiene un objetivo privado. Sobrevivid y gana quien tenga más puntos.',
      resWinBoss: '¡KRAKEN HUNDIDO!', hudBoss: 'KRAKEN', hudNoPower: '¡SIN ENERGÍA!', bossIncoming: '¡SURGE EL KRAKEN! ¡Hundidlo para ganar!',
      evSwap: '{name}: ¡tus controles están INVERTIDOS!', evCat: '¡Un gato se ha sentado en el móvil de {name}!',
      evCut: '¡APAGÓN! ¡Sin escudos ni bombeo!', evHq: 'El cuartel envía órdenes… ¿obedecer? 🤔',
      evHqFell: '¡{name} ha caído en la orden falsa del cuartel!', evHqOk: 'Nadie hace caso al cuartel. +50',
      evSwapPhone: '¡CONTROLES INVERTIDOS!', evCutPhone: 'APAGÓN', evCatPhone: '¡Toca al gato para espantarlo!',
      evHqHead: 'ORDEN DEL CUARTEL', hq_hold: '¡Alto el fuego!', hq_left: '¡Gira fuerte a la izquierda!',
      hq_down: '¡Apunta el escudo hacia abajo!', hq_rest: '¡Deja de bombear, descansa!',
      agSecret: 'Objetivo secreto', agTap: 'Toca para ocultar. Toca el icono para verlo otra vez.', agYour: 'Tu objetivo secreto',
      agDone: '¡Conseguido!', agFailed: 'Fallado', agPts: '{n} pts', agRank: 'Puesto n.º {n}', agYouWon: '¡Ganas las Agendas!',
      agWinner: 'Puntos de agenda + adivinanzas', agSunk: 'El barco se hundió, así que nadie gana. Estos eran los objetivos:',
      guessTitle: '¿Quién quería qué?', guessHint: '¡Adivinad el objetivo secreto de los demás en el móvil!',
      guessPhone: 'Elige el objetivo que crees que tenía cada jugador. +50 por acierto.',
      ag_hits3: 'Deja que 3 rocas golpeen el barco mientras llevas el Timón',
      ag_bossKill: 'Estar en el Cañón cuando muera el Kraken',
      ag_shots45: 'Disparar 45 balas de cañón',
      ag_blocks8: 'Bloquear 8 balas enemigas con los Escudos',
      ag_pumps150: 'Bombear la Pólvora 150 veces',
      ag_perfect4: 'Hacer 4 reparaciones perfectas',
      ag_clean2: 'Llevar el Timón 2 oleadas sin recibir ni un golpe',
      ag_variety4: 'Ocupar 4 puestos distintos',
      ag_lowHull: 'Terminar con el casco por debajo del 50%',
      ag_highHull: 'Terminar con el casco por encima del 80%',
      ag_skiffs3: 'Hundir 3 esquifes fantasma con el Cañón',
      ag_overheat2: 'Sobrecalentar el Cañón dos veces',
      toLobby: 'Sala',
      popBoom1: '¡PUM!', popBoom2: '¡BAM!', popBoom3: '¡BUM!',
      popHit1: '¡CRASH!', popHit2: '¡AY!', popHot: '¡QUEMA!',
      dbgHurt: 'Casco −20',
      dbgWin: 'Ganar ya',

      tut_steering: 'Arrastra el dedo a izquierda y derecha para esquivar las rocas. ¡Mira la pantalla grande y grita!',
      tut_cannon: 'Toca donde quieras disparar. Arrastra para apuntar. ¡Si disparas demasiado se sobrecalienta!',
      skip: 'Saltar',
      steerHint: '◀ ARRASTRA PARA GIRAR ▶',
      cannonHint: 'TOCA PARA DISPARAR',
      endWin: '¡SOBREVIVISTEIS!',
      endLose: '¡BARCO HUNDIDO!',
      lookAtTv: 'Mira la pantalla grande.',
      endScore: 'Puntos: {n}',

      hudPower: 'PÓLVORA',
      popBlock: '¡BLOQUEO!', popDrone: '¡ATAQUE!', popFix: 'ARREGLADO +{n}', popNoPower: '¡SIN PÓLVORA!',
      waveClear: '¡OLEADA {n} SUPERADA!',
      swapTitle: '¡CAMBIO DE PUESTOS!',
      swapIn: 'Cambiamos en {n}…',
      waveGo: 'OLEADA {n}',
      resWaves: 'Oleadas superadas: {n}/{max}',
      dbgSkip: 'Saltar oleada',
      dbgWave8: 'Oleada 8',
      dbgPlayOff: 'Bots juegan: NO',
      dbgPlaySloppy: 'Bots juegan: MAL',
      dbgPlayGood: 'Bots juegan: BIEN',

      tut_shields: 'Arrastra por el dial para apuntar el escudo hacia los cañonazos. ¡Los escudos gastan pólvora!',
      tut_engine: 'Toca IZQUIERDA, DERECHA, IZQUIERDA, DERECHA lo más rápido que puedas. ¡Tú preparas la pólvora que necesitan todos!',
      tut_repair: 'MANTÉN el botón y suéltalo cuando el anillo esté en verde. ¡Con buen tiempo se repara el casco!',
      tut_radar: 'Solo TÚ ves los arrecifes ocultos. ¡Grita dónde están: izquierda, derecha, qué columna!',
      shieldHint: 'ARRASTRA PARA APUNTAR EL ESCUDO',
      engineHint: '¡ALTERNA IZQUIERDA / DERECHA!',
      repairHint: 'MANTÉN Y SUELTA EN VERDE',
      radarHint: '¡GRITA LO QUE VES!',
      nextTitle: 'PRÓXIMOS PUESTOS',
      powerLbl: 'PÓLVORA',
      hullLbl: 'CASCO',
      holdBtn: 'MANTÉN',
      repPerfect: '¡PERFECTO!', repOk: 'BIEN', repSnap: '¡CRACK!',
      radarClear: 'TODO DESPEJADO',
      colLbl: 'COLUMNA {n}'
    }
  };

  // The hidden rocket theme: the original spaceship wording, applied on top of the pirate text.
  var ROCKET = {
    en: {
      resWinBoss: 'MOTHERSHIP DOWN!', hudBoss: 'MOTHERSHIP', bossIncoming: 'THE MOTHERSHIP ARRIVES! Blast it to win!',
      ag_bossKill: 'Be on the Cannon when the Mothership dies', ag_hits3: 'Let 3 asteroids hit the ship while you hold the Steering',
      connectingBroker: 'Opening the hangar…',
      layout5: 'One station each, plus Repair',
      layout6: 'One station each, plus Repair and Radar',
      st_steering: 'Steering',
      st_engine: 'Engine',
      st_repair: 'Repair',
      st_radar: 'Radar',
      resLose: 'THE SHIP FELL APART!',
      resSmashed: 'Asteroids smashed: {n}',
      tut_steering: 'Drag your finger left and right to dodge the asteroids. Look at the big screen and shout!',
      endLose: 'SHIP DESTROYED!',
      hudPower: 'POWER',
      popNoPower: 'NO POWER!',
      powerLbl: 'POWER',
      tut_shields: 'Drag around the dial to point the shield at incoming fire. Shields use power!',
      tut_engine: 'Tap LEFT, RIGHT, LEFT, RIGHT as fast as you can. You make the power everyone else needs!',
      tut_repair: 'HOLD the button and let go when the ring is in the green. Perfect timing fixes the hull!',
      tut_radar: 'Only YOU can see the invisible rocks. Shout where they are: left, right, which column!'
    },
    es: {
      resWinBoss: '¡NODRIZA DESTRUIDA!', hudBoss: 'NODRIZA', bossIncoming: '¡LLEGA LA NODRIZA! ¡Destruidla para ganar!',
      ag_bossKill: 'Estar en el Cañón cuando muera la Nodriza', ag_hits3: 'Deja que 3 asteroides golpeen la nave mientras llevas la Dirección',
      title: 'Una nave, muchas manos',
      connectingBroker: 'Abriendo el hangar…',
      layout5: 'Un puesto para cada uno, más Reparación',
      layout6: 'Un puesto para cada uno, más Reparación y Radar',
      st_engine: 'Motor',
      st_repair: 'Reparación',
      st_radar: 'Radar',
      roomFull: 'La nave está llena (máx. {max}).',
      resLose: '¡LA NAVE SE HA DESHECHO!',
      resSmashed: 'Asteroides destruidos: {n}',
      tut_steering: 'Arrastra el dedo a izquierda y derecha para esquivar asteroides. ¡Mira la pantalla grande y grita!',
      endLose: '¡NAVE DESTRUIDA!',
      hudPower: 'ENERGÍA',
      popNoPower: '¡SIN ENERGÍA!',
      powerLbl: 'ENERGÍA',
      tut_shields: 'Arrastra por el dial para apuntar el escudo hacia los disparos. ¡Los escudos gastan energía!',
      tut_engine: 'Toca IZQUIERDA, DERECHA, IZQUIERDA, DERECHA lo más rápido que puedas. ¡Tú fabricas la energía de todos!',
      tut_repair: 'MANTÉN el botón y suéltalo cuando el anillo esté en verde. ¡Con buen tiempo se arregla el casco!',
      tut_radar: 'Solo TÚ ves las rocas invisibles. ¡Grita dónde están: izquierda, derecha, qué columna!'
    }
  };

  var LS_LANG = 'oneship.lang';
  var LS_MANUAL = 'oneship.langManual';
  var listeners = [];

  function ls(get, key, val) {
    try {
      if (get) return root.localStorage.getItem(key);
      root.localStorage.setItem(key, val);
    } catch (e) { /* storage blocked */ }
    return null;
  }

  function detect() {
    var nav = (root.navigator && root.navigator.language) || 'en';
    return nav.toLowerCase().indexOf('es') === 0 ? 'es' : 'en';
  }

  var lang = ls(true, LS_LANG);
  if (!DICT[lang]) lang = detect();

  function t(key, params) {
    var s = null;
    if (NS.Theme && NS.Theme.isRocket() && ROCKET[lang]) s = ROCKET[lang][key];
    if (s == null) s = (DICT[lang] && DICT[lang][key]);
    if (s == null) s = DICT.en[key];
    if (s == null) return key;
    if (params) {
      s = s.replace(/\{(\w+)\}/g, function (m, k) {
        return params[k] != null ? params[k] : m;
      });
    }
    return s;
  }

  function apply(rootEl) {
    var doc = root.document;
    if (!doc) return;
    rootEl = rootEl || doc;
    var i, els;
    els = rootEl.querySelectorAll('[data-i18n]');
    for (i = 0; i < els.length; i++) els[i].textContent = t(els[i].getAttribute('data-i18n'));
    els = rootEl.querySelectorAll('[data-i18n-ph]');
    for (i = 0; i < els.length; i++) els[i].setAttribute('placeholder', t(els[i].getAttribute('data-i18n-ph')));
    doc.documentElement.lang = lang;
    if (doc.title !== undefined) doc.title = t('title');
  }

  function setLang(l, manual) {
    if (!DICT[l] || l === lang) return;
    lang = l;
    if (manual) { ls(false, LS_LANG, l); ls(false, LS_MANUAL, '1'); }
    apply();
    listeners.forEach(function (fn) { fn(lang); });
  }

  if (NS.Theme) NS.Theme.onChange(function () { apply(); listeners.forEach(function (fn) { fn(lang); }); });

  NS.I18n = {
    ROCKET: ROCKET,
    DICT: DICT,
    t: t,
    apply: apply,
    lang: function () { return lang; },
    // User pressed the language button.
    set: function (l) { setLang(l, true); },
    toggle: function () { setLang(lang === 'en' ? 'es' : 'en', true); },
    // Host told us its language; only follow if the user never chose manually.
    followHost: function (l) { if (!ls(true, LS_MANUAL)) setLang(l, false); },
    onChange: function (fn) { listeners.push(fn); }
  };

  if (typeof module !== 'undefined') module.exports = NS.I18n;
})(typeof window !== 'undefined' ? window : globalThis);
