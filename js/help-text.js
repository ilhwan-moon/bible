// 사용법·둘러보기 글 (3개 언어). 어르신도 읽기 쉽게 짧은 문장으로.
// 버튼 이름은 js/i18n.js 의 화면 글과 같게 씁니다. 그림은 img/help/<언어>/<항목>.webp
export const TOPICS = ['today', 'read', 'search', 'highlight', 'notes', 'ask', 'dict', 'plans', 'memory', 'login', 'home'];
export const TOUR = ['today', 'read', 'highlight', 'notes', 'plans', 'help'];

export const HELP = {
  ko: {
    ui: { help: '사용법', tourAgain: '둘러보기 다시 보기', all: '모든 사용법', prev: '이전', next: '다음', skip: '건너뛰기', start: '시작하기', pick: '알고 싶은 것을 누르세요.', here: '이 화면 사용법', video: '▶ 데모 영상 보기', videoTitle: '데모 영상', videoNote: '배경음악과 자막으로 안내합니다.', videoFail: '영상을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.' },
    topics: {
      today: ['오늘 화면', ['맨 아래 「오늘」을 누르면 오늘의 말씀과 이어 읽기가 보입니다.', '「이번 주 읽을 곳」에서 요일과 장을 고릅니다.', '교회 소식의 설교 영상을 재생하고, 바로 아래 사진 카드의 「단상」을 눌러 원문을 읽습니다.', '교회학교 공과는 단상 아래에 있습니다.']],
      read: ['성경 읽기', ['맨 아래 「읽기」를 누릅니다.', '상단의 책·장 이름을 눌러 성경을 고르고 ‹ ›로 장을 바꿉니다.', '아이패드·컴퓨터는 상단의 「책갈피·최근」, 휴대폰은 「도구」 단추를 눌러 책갈피를 4곳까지 담고, 최근 읽은 장으로 바로 돌아갑니다.', '글자 크기와 단어 뜻·메모·필기 표시를 상단에서 바꿉니다.', '절을 눌러 형광펜·메모·노트·질문·절 책갈피를 사용합니다.', '끝까지 읽으면 해당 장이 읽음으로 표시됩니다.']],
      search: ['검색', ['맨 아래 「검색」을 누릅니다.', '찾고 싶은 낱말을 씁니다. 예: 사랑', '「찾기」를 누릅니다.', '나온 구절을 누르면 그 말씀이 열립니다.', '읽기 화면에서 「찾기」(휴대폰은 「도구」 단추)를 누르고 「요 3 16」이나 「요 3:16」처럼 쓰면 바로 갑니다.']],
      highlight: ['형광펜', ['읽기 화면에서 칠하고 싶은 절을 누릅니다.', '아래에 나오는 색 동그라미를 누릅니다.', '지우려면 절을 다시 누르고 ✕ 를 누릅니다.', '칠한 곳은 「내 기록」→「형광펜」에 모입니다.', '로그인하면 말씀 끝에 「12명」처럼 형광펜을 칠한 사람 수가 나옵니다. 3명 이상일 때만 나오고, 누가 칠했는지는 나오지 않습니다. 숫자는 하루 한 번 바뀝니다.', '설정(⚙)에서 끄면 숫자가 보이지 않고, 내 것도 세지 않습니다.']],
      notes: ['노트', ['절을 누른 뒤 「메모」(짧게) 또는 「노트」(길게)를 누릅니다.', '글을 쓰고 「저장」을 누릅니다.', '설교·회의 노트는 「■ 항목」 아래에 이어 씁니다. 비워 둔 항목은 저장할 때 지워집니다.', '맨 아래 「내 기록」→「노트」에서 다시 볼 수 있습니다.', '「새 노트」(휴대폰은 오른쪽 아래 ＋)로 설교·기도제목도 적을 수 있습니다.', '휴대폰에서는 맨 위 돋보기로 찾고, 그 옆 걸러내기로 정렬·기간·권을 고릅니다.']],
      ask: ['궁금한 말씀', ['읽다가 궁금한 절을 누르고 「질문」을 누릅니다.', '궁금한 것을 쓰고 「저장」을 누릅니다. 그 절에 작은 ? 가 생깁니다.', '답을 들으면 ? 를 누르고 「답 달기」를 누릅니다. 답한 사람·출처·날짜도 적을 수 있습니다.', '더 알게 되면 「답 덧붙이기」를 누릅니다. 고치기 전 내용은 「수정 이력」에 남습니다.', '모두 보려면 「내 기록」→「궁금한 말씀」. 낱말·권·「답 기다림/답함」으로 찾습니다.', '「내 기록」 → 「궁금한 말씀」 → 「나눈 질문과 답변」에서 목사님이 나누신 글을 봅니다(로그인 필요). 읽는 장과 관련된 글은 본문 아래에도 보입니다.']],
      dict: ['내 성경 사전', ['읽기 화면에서 어려운 낱말이 있는 절을 누릅니다.', '「단어 뜻」을 누릅니다.', '알고 싶은 낱말을 누릅니다.', '「⭐ 단어장」을 누르면 내 성경 사전에 담깁니다.', '담은 낱말은 「내 기록」→「단어장」에서 봅니다.']],
      plans: ['읽기표', ['읽기표가 없으면 「오늘」 화면의 큰 「맥체인으로 시작하기」 단추를 누릅니다. 다른 읽기표는 「다른 읽기표 고르기」나 맨 아래 「현황」에서 고릅니다. 카드마다 기간과 하루 분량이 적혀 있습니다.', '필요하면 시작일을 바꾸고, 카드의 「이 읽기표로 시작」을 한 번 누르면 끝입니다.', '읽기표를 더하려면 「현황」의 「읽기표 추가하기」(한 해에 2개까지), 빼려면 읽기표 카드 맨 아래 「이 읽기표 빼기」를 누릅니다. 읽은 기록은 그대로 남습니다.', '오늘 읽을 곳은 「오늘」 화면에도 나옵니다.', '장을 끝까지 읽으면 자동으로 표시되고, 교회와 함께 읽는 인원 및 지난 기록도 볼 수 있습니다.']],
      memory: ['성구암송', ['맨 아래 「오늘」을 누릅니다.', '교회 소식에서 「이번 주 성구암송 하러 가기」를 누르면 성구암송 앱에서 내 교회의 이번 주 말씀이 열립니다.', '안 보이거나 다른 교회 말씀이면 설정(⚙)에서 내 교회를 고르고 「교회 일정·주일 소식지 보기」를 켭니다.']],
      login: ['로그인', ['로그인하지 않아도 성경을 읽을 수 있습니다.', '「오늘」 화면 오른쪽 위 ⚙(설정)을 누릅니다.', '아래로 내려 「구글로 로그인」을 누릅니다.', '로그인하면 형광펜·노트·읽기 기록이 계정에 저장되고, 다른 휴대폰에서도 보입니다.']],
      home: ['홈 화면 바로가기', ['아이폰: Safari로 열고 공유 버튼(네모에서 위로 향한 화살표) → 「홈 화면에 추가」.', '갤럭시 등: Chrome으로 열고 오른쪽 위 ⋮ → 「홈 화면에 추가」 또는 「앱 설치」.', '카카오톡 안에서 열렸다면 먼저 Safari나 Chrome으로 여세요.', '설정(⚙)의 「홈 화면에 추가」를 눌러도 방법이 나옵니다.']],
    },
    tour: {
      today: ['오늘의 말씀과 단상', '이번 주 읽을 곳을 먼저 확인하고, 교회 소식 아래 사진 카드에서 단상을 엽니다.'],
      read: ['성경 읽기', '상단에서 성경을 고르고 책갈피 4곳과 최근 읽은 장으로 빠르게 이동합니다.'],
      highlight: ['형광펜과 노트', '절을 누르면 색을 칠하거나 메모를 쓸 수 있습니다.'],
      notes: ['내 기록', '형광펜·노트·질문·책갈피·단어장을 한곳에서 찾고 정리합니다.'],
      plans: ['읽기표', '맥체인이 기본입니다. 「현황」에서 읽기표를 고르고 읽음 기록을 확인합니다.'],
      help: ['궁금하면 ? 를 누르세요', '화면 오른쪽 위의 ? 를 누르면 그 화면 설명이 나옵니다. 설정에서도 볼 수 있습니다.'],
    },
  },
  en: {
    ui: { help: 'How to use', tourAgain: 'Show the tour again', all: 'All topics', prev: 'Back', next: 'Next', skip: 'Skip', start: 'Get started', pick: 'Tap what you want to learn.', here: 'Help for this screen', video: '▶ Watch the demo video', videoTitle: 'Demo video', videoNote: 'Background music only. Captions are in Korean.', videoFail: 'Could not load the video. Check your connection.' },
    topics: {
      today: ['Today screen', ['Tap “Today” for the daily verse and Continue reading.', 'Choose a day and chapter in This week’s reading.', 'Play a sermon in Church news, then open a Reflection from the photo cards below it.', 'The church school lesson follows the Reflection cards.']],
      read: ['Reading the Bible', ['Tap “Read” at the bottom.', 'Choose a book and chapter at the top, or use ‹ › to change chapters.', 'Tap “Saved · Recent” at the top (on a phone, the tools button) to keep up to four bookmarks and return to a recently read chapter.', 'Adjust text size and word meanings, memos and handwriting in the top tools.', 'Tap a verse for highlights, a memo, a note, a question or a verse bookmark.', 'A chapter is marked when you read to the end.']],
      search: ['Search', ['Tap “Search” at the bottom.', 'Type a word. Example: love', 'Tap the “Search” button.', 'Tap a verse in the list to open it.', 'On the reading screen, tap “Find” (on a phone, the tools button) and type “John 3 16” or “John 3:16” to go straight there.']],
      highlight: ['Highlighting', ['On the reading screen, tap a verse.', 'Tap one of the color circles at the bottom.', 'To remove it, tap the verse again and tap ✕.', 'Find them all in “My notes” → “Highlights”.', 'When you are signed in, a number like “12 people” after a verse shows how many highlighted it. It appears only for 3 or more people, never shows who, and updates once a day.', 'Turn it off in Settings (⚙) to hide the numbers and leave yours out.']],
      notes: ['Notes', ['Tap a verse, then “Memo” (short) or “Notes” (long).', 'Write, then tap “Save”.', 'Sermon and meeting notes start with “■” headings: write under them. Empty ones are removed when you save.', 'Read them again in “My notes” → “Notes”.', 'Use “New note” (＋ at the bottom right on phones) for sermons and prayer requests.', 'On phones, search with the magnifier at the top and use the filter button next to it for sort, period and book.']],
      ask: ['Questions on verses', ['While reading, tap the verse and then “Ask”.', 'Write your question and tap “Save”. A small ? appears by the verse.', 'When you learn the answer, tap ? and then “Add answer”. You can note who answered, the source and the date.', 'Tap “Add another answer” to add more. Earlier wording is kept under “Edit history”.', 'See them all in “My notes” → “Questions”. Search, or filter by book and “Waiting / Answered”.', 'In “My records” → “Questions”, tap “Shared questions and answers” to read answers pastors have shared (sign-in needed). Ones about the chapter you are reading also appear below the text.']],
      dict: ['My Bible dictionary', ['Tap the verse that has a hard word.', 'Tap “Word meaning”.', 'Tap the word you want to know.', 'Tap “⭐ Save word” to keep it.', 'Saved words are in “My notes” → “Words”.']],
      plans: ['Reading plans', ['With no plan yet, tap the big “Start M’Cheyne” button on “Today”. For another plan, tap “Choose another plan” or open “Progress”. Each card shows its length and daily amount.', 'Change the start date if you like, then tap “Start this plan” on the card. That is all.', 'To add another, tap “Add a reading plan” in “Progress” (up to 2 a year). To remove one, tap “Remove this plan” at the bottom of its card. Your reading record stays.', 'Today’s chapters also appear on “Today”.', 'Reading to the end marks a chapter. You can also see the church reading count and past dates.']],
      memory: ['Memory verse', ['Tap “Today” at the bottom.', 'In Church news, tap “Memorize this week’s verse” to open your church’s verse in the memory verse app.', 'Not there, or another church’s verse? In Settings (⚙), choose your church and turn on church events.']],
      login: ['Signing in', ['You can read without signing in.', 'On the “Today” screen, tap ⚙ (Settings) at the top right.', 'Scroll down and tap “Sign in with Google”.', 'Then your highlights, notes and reading record are saved and appear on your other devices.']],
      home: ['Home screen icon', ['iPhone: open in Safari, tap Share (square with an up arrow) → “Add to Home Screen”.', 'Android: open in Chrome, tap ⋮ at the top right → “Add to Home screen” or “Install app”.', 'If it opened inside a chat app, open it in Safari or Chrome first.', '“Add to Home Screen” in Settings (⚙) also shows how.']],
    },
    tour: {
      today: ['Today and Reflections', 'See this week’s reading first, then open Reflection photo cards below Church news.'],
      read: ['Read the Bible', 'Choose a passage at the top; use four bookmarks and recent chapters to return quickly.'],
      highlight: ['Highlights and notes', 'Tap a verse to color it or write a memo.'],
      notes: ['My records', 'Find highlights, notes, questions, bookmarks and saved words together.'],
      plans: ['Reading plans', 'M’Cheyne is the main plan. In “Progress”, choose a plan and review your reading.'],
      help: ['Questions? Tap ?', 'The ? at the top right explains the screen you are on. Help is also in Settings.'],
    },
  },
  es: {
    ui: { help: 'Cómo se usa', tourAgain: 'Ver el recorrido otra vez', all: 'Todos los temas', prev: 'Atrás', next: 'Siguiente', skip: 'Omitir', start: 'Empezar', pick: 'Toque lo que quiere aprender.', here: 'Ayuda de esta pantalla', video: '▶ Ver el video de demostración', videoTitle: 'Video de demostración', videoNote: 'Solo música de fondo. Los subtítulos están en coreano.', videoFail: 'No se pudo cargar el video. Revise la conexión.' },
    topics: {
      today: ['Pantalla Hoy', ['Toque «Hoy» para ver el versículo del día y seguir leyendo.', 'Elija un día y un capítulo en La lectura de esta semana.', 'Abra un sermón en Noticias de la iglesia y, debajo, una Reflexión en las tarjetas con foto.', 'La lección dominical aparece después de las Reflexiones.']],
      read: ['Leer la Biblia', ['Toque «Leer» abajo.', 'Elija el libro y capítulo arriba o use ‹ › para cambiar de capítulo.', 'Toque «Guardados» arriba (en el teléfono, el botón de herramientas) para guardar hasta cuatro marcadores y volver a capítulos recientes.', 'Ajuste el tamaño y la vista de palabras, notas y escritura en la barra superior.', 'Toque un versículo para resaltar, escribir una nota, preguntar o guardarlo.', 'Al leer hasta el final, el capítulo queda marcado.']],
      search: ['Buscar', ['Toque «Buscar» abajo.', 'Escriba una palabra. Ejemplo: amor', 'Toque el botón «Buscar».', 'Toque un versículo de la lista para abrirlo.', 'En la pantalla de lectura, toque «Buscar» (en el teléfono, el botón de herramientas) y escriba «Juan 3 16» o «Juan 3:16» para ir directo.']],
      highlight: ['Resaltar', ['En la lectura, toque un versículo.', 'Toque uno de los círculos de color de abajo.', 'Para quitarlo, toque otra vez el versículo y luego ✕.', 'Todos están en «Mis notas» → «Resaltados».', 'Con la sesión iniciada, un número como «12 personas» al final del versículo indica cuántas lo resaltaron. Aparece solo si son 3 o más, nunca dice quién y cambia una vez al día.', 'Desactívelo en Ajustes (⚙) para ocultar los números y no contar los suyos.']],
      notes: ['Notas', ['Toque un versículo y luego «Nota» (corta) o «Notas» (larga).', 'Escriba y toque «Guardar».', 'Las notas de sermón y reunión traen títulos «■»: escriba debajo. Los vacíos se quitan al guardar.', 'Vuelva a verlas en «Mis notas» → «Notas».', 'Con «Nueva nota» (＋ abajo a la derecha en el teléfono) puede anotar sermones y peticiones de oración.', 'En el teléfono, busque con la lupa de arriba y use el filtro de al lado para ordenar y elegir periodo y libro.']],
      ask: ['Preguntas sobre la Biblia', ['Al leer, toque el versículo y luego «Preguntar».', 'Escriba su pregunta y toque «Guardar». Aparece un ? pequeño junto al versículo.', 'Cuando sepa la respuesta, toque ? y «Responder». Puede anotar quién respondió, la fuente y la fecha.', 'Con «Añadir otra respuesta» puede agregar más. El texto anterior queda en «Historial».', 'Véalas en «Mis notas» → «Preguntas». Busque o filtre por libro y «Pendiente / Respondida».', 'En «Mis notas» → «Preguntas», toque «Preguntas y respuestas compartidas» para leer lo que comparten los pastores (hay que iniciar sesión). Las del capítulo que lee aparecen también bajo el texto.']],
      dict: ['Mi diccionario bíblico', ['Toque el versículo que tiene una palabra difícil.', 'Toque «Significado».', 'Toque la palabra que quiere conocer.', 'Toque «⭐ Guardar» para conservarla.', 'Las guardadas están en «Mis notas» → «Palabras».']],
      plans: ['Planes de lectura', ['Sin plan, toque el botón grande «Empezar M’Cheyne» en «Hoy». Para otro plan, toque «Elegir otro plan» o abra «Progreso». Cada una muestra su duración y lectura diaria.', 'Cambie la fecha de inicio si quiere y toque «Empezar este plan». Eso es todo.', 'Para añadir otro, toque «Añadir un plan de lectura» en «Progreso» (hasta 2 al año). Para quitarlo, toque «Quitar este plan» al final de su tarjeta. Su registro de lectura se conserva.', 'Los capítulos de hoy también aparecen en «Hoy».', 'Al terminar un capítulo, se marca. También puede ver cuántos leen con la iglesia y las fechas anteriores.']],
      memory: ['Versículo para memorizar', ['Toque «Hoy» abajo.', 'En las noticias de la iglesia, toque «Memorizar el versículo de la semana» para abrir el versículo de su iglesia.', '¿No aparece o es de otra iglesia? En Ajustes (⚙) elija su iglesia y active los eventos de la iglesia.']],
      login: ['Iniciar sesión', ['Puede leer sin iniciar sesión.', 'En la pantalla «Hoy», toque ⚙ (Ajustes) arriba a la derecha.', 'Baje y toque «Entrar con Google».', 'Así sus resaltados, notas y lecturas se guardan y aparecen en sus otros aparatos.']],
      home: ['Icono en la pantalla de inicio', ['iPhone: abra en Safari, toque Compartir (cuadro con flecha) → «Añadir a pantalla de inicio».', 'Android: abra en Chrome, toque ⋮ arriba a la derecha → «Añadir a pantalla de inicio» o «Instalar».', 'Si se abrió dentro de un chat, ábrala primero en Safari o Chrome.', '«Añadir a pantalla de inicio» en Ajustes (⚙) también explica cómo.']],
    },
    tour: {
      today: ['Hoy y Reflexiones', 'Vea primero la lectura semanal; las Reflexiones con foto están debajo de Noticias de la iglesia.'],
      read: ['Lea la Biblia', 'Elija un pasaje arriba y vuelva con cuatro marcadores o capítulos recientes.'],
      highlight: ['Resaltados y notas', 'Toque un versículo para colorearlo o escribir un apunte.'],
      notes: ['Mis registros', 'Encuentre resaltados, notas, preguntas, marcadores y palabras guardadas.'],
      plans: ['Planes de lectura', 'M’Cheyne es el plan principal. En «Progreso», elija un plan y revise su lectura.'],
      help: ['¿Dudas? Toque ?', 'El ? de arriba a la derecha explica la pantalla. La ayuda también está en Ajustes.'],
    },
  },
};
