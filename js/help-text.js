// 사용법·둘러보기 글 (3개 언어). 어르신도 읽기 쉽게 짧은 문장으로.
// 버튼 이름은 js/i18n.js 의 화면 글과 같게 씁니다. 그림은 img/help/<언어>/<항목>.webp
export const TOPICS = ['today', 'read', 'search', 'highlight', 'notes', 'ask', 'dict', 'plans', 'memory', 'login', 'home'];
export const TOUR = ['read', 'highlight', 'plans', 'help'];

export const HELP = {
  ko: {
    ui: { help: '사용법', tourAgain: '둘러보기 다시 보기', all: '모든 사용법', prev: '이전', next: '다음', skip: '건너뛰기', start: '시작하기', pick: '알고 싶은 것을 누르세요.', here: '이 화면 사용법', video: '▶ 데모 영상 보기', videoTitle: '데모 영상', videoNote: '배경음악과 자막으로 안내합니다.', videoFail: '영상을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.' },
    topics: {
      today: ['오늘 화면', ['맨 아래 「오늘」을 누릅니다.', '오늘의 말씀이 보입니다. 「장 전체 읽기」를 누르면 그 장이 열립니다.', '「이어 읽기」에서 「읽기」를 누르면 읽던 곳으로 갑니다.', '아래로 내리면 이번 주 읽을 곳, 최근 기록, 교회 소식, 교회학교 공과가 차례로 있습니다.', '교회 소식의 설교 영상 그림을 누르면 바로 재생됩니다.']],
      read: ['성경 읽기', ['맨 아래 「읽기」를 누릅니다.', '위의 책·장 이름을 누르면 다른 성경으로 갑니다.', '‹ › 를 누르거나 화면을 옆으로 밀면 앞뒤 장으로 갑니다.', '글자가 작으면 「−  +」 의 + 를 누릅니다.', '끝까지 읽으면 「이 장 읽음」이 저절로 표시됩니다.']],
      search: ['검색', ['맨 아래 「검색」을 누릅니다.', '찾고 싶은 낱말을 씁니다. 예: 사랑', '「찾기」를 누릅니다.', '나온 구절을 누르면 그 말씀이 열립니다.', '읽기 화면의 찾기 칸에 「요 3:16」처럼 쓰면 바로 갑니다.']],
      highlight: ['형광펜', ['읽기 화면에서 칠하고 싶은 절을 누릅니다.', '아래에 나오는 색 동그라미를 누릅니다.', '지우려면 절을 다시 누르고 ✕ 를 누릅니다.', '칠한 곳은 「내 기록」→「형광펜」에 모입니다.']],
      notes: ['노트', ['절을 누른 뒤 「메모」(짧게) 또는 「노트」(길게)를 누릅니다.', '글을 쓰고 「저장」을 누릅니다.', '설교·회의 노트는 「■ 항목」 아래에 이어 씁니다. 비워 둔 항목은 저장할 때 지워집니다.', '맨 아래 「내 기록」→「노트」에서 다시 볼 수 있습니다.', '「새 노트」(휴대폰은 오른쪽 아래 ＋)로 설교·기도제목도 적을 수 있습니다.', '휴대폰에서는 맨 위 돋보기로 찾고, 그 옆 걸러내기로 정렬·기간·권을 고릅니다.']],
      ask: ['궁금한 말씀', ['읽다가 궁금한 절을 누르고 「질문」을 누릅니다.', '궁금한 것을 쓰고 「저장」을 누릅니다. 그 절에 작은 ? 가 생깁니다.', '답을 들으면 ? 를 누르고 「답 달기」를 누릅니다. 답한 사람·출처·날짜도 적을 수 있습니다.', '더 알게 되면 「답 덧붙이기」를 누릅니다. 고치기 전 내용은 「수정 이력」에 남습니다.', '모두 보려면 「내 기록」→「궁금한 말씀」. 낱말·권·「답 기다림/답함」으로 찾습니다.']],
      dict: ['내 성경 사전', ['읽기 화면에서 어려운 낱말이 있는 절을 누릅니다.', '「단어 뜻」을 누릅니다.', '알고 싶은 낱말을 누릅니다.', '「⭐ 단어장」을 누르면 내 성경 사전에 담깁니다.', '담은 낱말은 「내 기록」→「단어장」에서 봅니다.']],
      plans: ['읽기표', ['맨 아래 「현황」을 누릅니다.', '「읽기표 고르기」를 누릅니다.', '원하는 표를 고르고 「읽기표 추가」를 누릅니다.', '오늘 읽을 곳은 「오늘」 화면에도 나옵니다.', '장을 끝까지 읽으면 저절로 표시됩니다.']],
      memory: ['성구암송', ['맨 아래 「오늘」을 누릅니다.', '교회 소식에 이번 주 암송 구절이 보입니다.', '「성구암송 자세히 보기」를 누르면 성구암송 앱이 열립니다.', '안 보이면 설정(⚙)에서 교회를 「LA 중앙교회」로 고르고 「교회 일정·주일 소식지 보기」를 켭니다.']],
      login: ['로그인', ['로그인하지 않아도 성경을 읽을 수 있습니다.', '「오늘」 화면 오른쪽 위 ⚙(설정)을 누릅니다.', '아래로 내려 「구글로 로그인」을 누릅니다.', '로그인하면 형광펜·노트·읽기 기록이 계정에 저장되고, 다른 휴대폰에서도 보입니다.']],
      home: ['홈 화면 바로가기', ['아이폰: Safari로 열고 공유 버튼(네모에서 위로 향한 화살표) → 「홈 화면에 추가」.', '갤럭시 등: Chrome으로 열고 오른쪽 위 ⋮ → 「홈 화면에 추가」 또는 「앱 설치」.', '카카오톡 안에서 열렸다면 먼저 Safari나 Chrome으로 여세요.', '설정(⚙)의 「홈 화면에 추가」를 눌러도 방법이 나옵니다.']],
    },
    tour: {
      read: ['성경 읽기', '맨 아래 「읽기」를 누르고, 위의 책 이름을 눌러 읽을 곳을 고릅니다.'],
      highlight: ['형광펜과 노트', '절을 누르면 색을 칠하거나 메모를 쓸 수 있습니다.'],
      plans: ['읽기표', '「현황」에서 읽기표를 고르면 매일 읽을 곳을 알려 줍니다.'],
      help: ['궁금하면 ? 를 누르세요', '화면 오른쪽 위의 ? 를 누르면 그 화면 설명이 나옵니다. 설정에서도 볼 수 있습니다.'],
    },
  },
  en: {
    ui: { help: 'How to use', tourAgain: 'Show the tour again', all: 'All topics', prev: 'Back', next: 'Next', skip: 'Skip', start: 'Get started', pick: 'Tap what you want to learn.', here: 'Help for this screen', video: '▶ Watch the demo video', videoTitle: 'Demo video', videoNote: 'Background music only. Captions are in Korean.', videoFail: 'Could not load the video. Check your connection.' },
    topics: {
      today: ['Today screen', ['Tap “Today” at the bottom.', 'You see the verse of the day. Tap “Read the chapter” to open it.', 'Under “Continue reading”, tap “Read” to go back to your place.', 'Scroll down for this week’s reading, recent records, church news and the church school lesson.', 'In the church news, tap a sermon video picture to play it.']],
      read: ['Reading the Bible', ['Tap “Read” at the bottom.', 'Tap the book and chapter name at the top to go elsewhere.', 'Tap ‹ › or swipe sideways for the previous or next chapter.', 'If the letters are small, tap + in “−  +”.', 'When you read to the end, the chapter is marked as read.']],
      search: ['Search', ['Tap “Search” at the bottom.', 'Type a word. Example: love', 'Tap the “Search” button.', 'Tap a verse in the list to open it.', 'On the reading screen, type “John 3:16” to go straight there.']],
      highlight: ['Highlighting', ['On the reading screen, tap a verse.', 'Tap one of the color circles at the bottom.', 'To remove it, tap the verse again and tap ✕.', 'Find them all in “My notes” → “Highlights”.']],
      notes: ['Notes', ['Tap a verse, then “Memo” (short) or “Notes” (long).', 'Write, then tap “Save”.', 'Sermon and meeting notes start with “■” headings: write under them. Empty ones are removed when you save.', 'Read them again in “My notes” → “Notes”.', 'Use “New note” (＋ at the bottom right on phones) for sermons and prayer requests.', 'On phones, search with the magnifier at the top and use the filter button next to it for sort, period and book.']],
      ask: ['Questions on verses', ['While reading, tap the verse and then “Ask”.', 'Write your question and tap “Save”. A small ? appears by the verse.', 'When you learn the answer, tap ? and then “Add answer”. You can note who answered, the source and the date.', 'Tap “Add another answer” to add more. Earlier wording is kept under “Edit history”.', 'See them all in “My notes” → “Questions”. Search, or filter by book and “Waiting / Answered”.']],
      dict: ['My Bible dictionary', ['Tap the verse that has a hard word.', 'Tap “Word meaning”.', 'Tap the word you want to know.', 'Tap “⭐ Save word” to keep it.', 'Saved words are in “My notes” → “Words”.']],
      plans: ['Reading plans', ['Tap “Progress” at the bottom.', 'Tap “Choose a plan”.', 'Pick a plan and tap “Add plan”.', 'Today’s reading also shows on the “Today” screen.', 'A chapter is checked when you read to the end.']],
      memory: ['Memory verse', ['Tap “Today” at the bottom.', 'The church news shows this week’s memory verse.', 'Tap “Memory verse app” to open it.', 'Not there? In Settings (⚙), choose the LA church and turn on church events.']],
      login: ['Signing in', ['You can read without signing in.', 'On the “Today” screen, tap ⚙ (Settings) at the top right.', 'Scroll down and tap “Sign in with Google”.', 'Then your highlights, notes and reading record are saved and appear on your other devices.']],
      home: ['Home screen icon', ['iPhone: open in Safari, tap Share (square with an up arrow) → “Add to Home Screen”.', 'Android: open in Chrome, tap ⋮ at the top right → “Add to Home screen” or “Install app”.', 'If it opened inside a chat app, open it in Safari or Chrome first.', '“Add to Home Screen” in Settings (⚙) also shows how.']],
    },
    tour: {
      read: ['Read the Bible', 'Tap “Read” at the bottom, then tap the book name to choose a passage.'],
      highlight: ['Highlights and notes', 'Tap a verse to color it or write a memo.'],
      plans: ['Reading plans', 'Choose a plan in “Progress” to see what to read each day.'],
      help: ['Questions? Tap ?', 'The ? at the top right explains the screen you are on. Help is also in Settings.'],
    },
  },
  es: {
    ui: { help: 'Cómo se usa', tourAgain: 'Ver el recorrido otra vez', all: 'Todos los temas', prev: 'Atrás', next: 'Siguiente', skip: 'Omitir', start: 'Empezar', pick: 'Toque lo que quiere aprender.', here: 'Ayuda de esta pantalla', video: '▶ Ver el video de demostración', videoTitle: 'Video de demostración', videoNote: 'Solo música de fondo. Los subtítulos están en coreano.', videoFail: 'No se pudo cargar el video. Revise la conexión.' },
    topics: {
      today: ['Pantalla Hoy', ['Toque «Hoy» abajo.', 'Verá el versículo del día. Toque «Leer el capítulo» para abrirlo.', 'En «Seguir leyendo», toque «Leer» para volver donde estaba.', 'Más abajo están la lectura de la semana, sus apuntes recientes, las noticias de la iglesia y la lección dominical.', 'En las noticias de la iglesia, toque la imagen de un sermón para verlo.']],
      read: ['Leer la Biblia', ['Toque «Leer» abajo.', 'Toque el nombre del libro arriba para ir a otro pasaje.', 'Toque ‹ › o deslice hacia un lado para cambiar de capítulo.', 'Si la letra es pequeña, toque + en «−  +».', 'Al leer hasta el final, el capítulo queda marcado.']],
      search: ['Buscar', ['Toque «Buscar» abajo.', 'Escriba una palabra. Ejemplo: amor', 'Toque el botón «Buscar».', 'Toque un versículo de la lista para abrirlo.', 'En la pantalla de lectura puede escribir «Juan 3:16» para ir directo.']],
      highlight: ['Resaltar', ['En la lectura, toque un versículo.', 'Toque uno de los círculos de color de abajo.', 'Para quitarlo, toque otra vez el versículo y luego ✕.', 'Todos están en «Mis notas» → «Resaltados».']],
      notes: ['Notas', ['Toque un versículo y luego «Nota» (corta) o «Notas» (larga).', 'Escriba y toque «Guardar».', 'Las notas de sermón y reunión traen títulos «■»: escriba debajo. Los vacíos se quitan al guardar.', 'Vuelva a verlas en «Mis notas» → «Notas».', 'Con «Nueva nota» (＋ abajo a la derecha en el teléfono) puede anotar sermones y peticiones de oración.', 'En el teléfono, busque con la lupa de arriba y use el filtro de al lado para ordenar y elegir periodo y libro.']],
      ask: ['Preguntas sobre la Biblia', ['Al leer, toque el versículo y luego «Preguntar».', 'Escriba su pregunta y toque «Guardar». Aparece un ? pequeño junto al versículo.', 'Cuando sepa la respuesta, toque ? y «Responder». Puede anotar quién respondió, la fuente y la fecha.', 'Con «Añadir otra respuesta» puede agregar más. El texto anterior queda en «Historial».', 'Véalas en «Mis notas» → «Preguntas». Busque o filtre por libro y «Pendiente / Respondida».']],
      dict: ['Mi diccionario bíblico', ['Toque el versículo que tiene una palabra difícil.', 'Toque «Significado».', 'Toque la palabra que quiere conocer.', 'Toque «⭐ Guardar» para conservarla.', 'Las guardadas están en «Mis notas» → «Palabras».']],
      plans: ['Planes de lectura', ['Toque «Progreso» abajo.', 'Toque «Elegir un plan».', 'Elija un plan y toque «Añadir plan».', 'La lectura de hoy también aparece en «Hoy».', 'El capítulo se marca al leerlo hasta el final.']],
      memory: ['Versículo para memorizar', ['Toque «Hoy» abajo.', 'En las noticias de la iglesia está el versículo de la semana.', 'Toque «App de memorización» para abrirla.', '¿No aparece? En Ajustes (⚙) elija la iglesia de LA y active los eventos de la iglesia.']],
      login: ['Iniciar sesión', ['Puede leer sin iniciar sesión.', 'En la pantalla «Hoy», toque ⚙ (Ajustes) arriba a la derecha.', 'Baje y toque «Entrar con Google».', 'Así sus resaltados, notas y lecturas se guardan y aparecen en sus otros aparatos.']],
      home: ['Icono en la pantalla de inicio', ['iPhone: abra en Safari, toque Compartir (cuadro con flecha) → «Añadir a pantalla de inicio».', 'Android: abra en Chrome, toque ⋮ arriba a la derecha → «Añadir a pantalla de inicio» o «Instalar».', 'Si se abrió dentro de un chat, ábrala primero en Safari o Chrome.', '«Añadir a pantalla de inicio» en Ajustes (⚙) también explica cómo.']],
    },
    tour: {
      read: ['Lea la Biblia', 'Toque «Leer» abajo y luego el nombre del libro para elegir el pasaje.'],
      highlight: ['Resaltados y notas', 'Toque un versículo para colorearlo o escribir un apunte.'],
      plans: ['Planes de lectura', 'Elija un plan en «Progreso» para saber qué leer cada día.'],
      help: ['¿Dudas? Toque ?', 'El ? de arriba a la derecha explica la pantalla. La ayuda también está en Ajustes.'],
    },
  },
};
