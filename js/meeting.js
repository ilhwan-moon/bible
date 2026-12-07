// 회의 노트 양식: 안건(agenda)·본문 뼈대·제목 예시. 고르면 빈 칸에 채워 넣습니다.
//  여러 회의록 도구의 좋은 점을 모았습니다: 미리 적는 안건, 결정 사항을 따로, 담당·기한이 있는 할 일,
//  지난 회의에서 못 끝낸 할 일 이어 가기, 한 번에 공유하는 회의록.
const T = {
  ko: {
    regular: ['정기 회의', '정기 회의',
      '1. 여는 기도·말씀\n2. 지난 회의 할 일 확인\n3. 보고 사항\n4. 논의 안건\n5. 광고·기타\n6. 마치는 기도',
      '■ 보고\n- \n\n■ 논의\n- \n\n■ 기타\n- '],
    board: ['임원·위원회', '임원회의',
      '1. 개회 기도\n2. 지난 회의록 확인\n3. 재정 보고\n4. 부서별 보고\n5. 안건 심의\n6. 다음 일정\n7. 폐회 기도',
      '■ 재정 보고\n- \n\n■ 부서별 보고\n- \n\n■ 안건 심의\n- 안건:\n  의견:\n  결과: '],
    oneOnOne: ['1:1 면담', '1:1 면담',
      '1. 근황·감사\n2. 지난번 나눈 것 돌아보기\n3. 고민·도움이 필요한 것\n4. 다음 걸음\n5. 함께 기도',
      '■ 근황\n- \n\n■ 나눈 이야기\n- \n\n■ 기도제목\n- '],
    event: ['행사 기획', '행사 준비 회의',
      '1. 목적·대상\n2. 날짜·장소\n3. 프로그램\n4. 역할 분담\n5. 예산\n6. 홍보\n7. 준비 일정',
      '■ 목적·대상\n- \n\n■ 프로그램\n- \n\n■ 역할 분담\n- \n\n■ 예산\n- '],
    ideas: ['아이디어 회의', '아이디어 회의',
      '1. 문제·목표 정리\n2. 아이디어 내기 (판단하지 않기)\n3. 묶고 고르기\n4. 다음 할 일',
      '■ 목표\n- \n\n■ 나온 아이디어\n- \n\n■ 고른 것과 이유\n- '],
  },
  en: {
    regular: ['Regular meeting', 'Regular meeting',
      '1. Opening prayer & word\n2. Review last action items\n3. Reports\n4. Discussion items\n5. Announcements\n6. Closing prayer',
      '■ Reports\n- \n\n■ Discussion\n- \n\n■ Other\n- '],
    board: ['Board / committee', 'Board meeting',
      '1. Opening prayer\n2. Approve last minutes\n3. Finance report\n4. Ministry reports\n5. Motions\n6. Upcoming dates\n7. Closing prayer',
      '■ Finance\n- \n\n■ Ministry reports\n- \n\n■ Motions\n- Motion:\n  Discussion:\n  Result: '],
    oneOnOne: ['1:1', '1:1',
      '1. Check-in & thanks\n2. Since last time\n3. Struggles & needs\n4. Next steps\n5. Pray together',
      '■ Check-in\n- \n\n■ What we talked about\n- \n\n■ Prayer requests\n- '],
    event: ['Event planning', 'Event planning',
      '1. Purpose & audience\n2. Date & place\n3. Program\n4. Roles\n5. Budget\n6. Promotion\n7. Timeline',
      '■ Purpose\n- \n\n■ Program\n- \n\n■ Roles\n- \n\n■ Budget\n- '],
    ideas: ['Brainstorm', 'Brainstorm',
      '1. Define the problem\n2. Generate ideas (no judging)\n3. Group & choose\n4. Next steps',
      '■ Goal\n- \n\n■ Ideas\n- \n\n■ Chosen & why\n- '],
  },
  es: {
    regular: ['Reunión regular', 'Reunión regular',
      '1. Oración y palabra\n2. Revisar tareas anteriores\n3. Informes\n4. Temas a tratar\n5. Anuncios\n6. Oración final',
      '■ Informes\n- \n\n■ Temas\n- \n\n■ Otros\n- '],
    board: ['Junta / comité', 'Reunión de junta',
      '1. Oración de apertura\n2. Aprobar el acta anterior\n3. Informe financiero\n4. Informes de ministerios\n5. Propuestas\n6. Próximas fechas\n7. Oración final',
      '■ Finanzas\n- \n\n■ Ministerios\n- \n\n■ Propuestas\n- Propuesta:\n  Opiniones:\n  Resultado: '],
    oneOnOne: ['Uno a uno', 'Reunión uno a uno',
      '1. Cómo estás y gratitud\n2. Desde la última vez\n3. Luchas y necesidades\n4. Próximos pasos\n5. Orar juntos',
      '■ Cómo está\n- \n\n■ Lo que hablamos\n- \n\n■ Peticiones\n- '],
    event: ['Planear evento', 'Planificación de evento',
      '1. Propósito y público\n2. Fecha y lugar\n3. Programa\n4. Responsables\n5. Presupuesto\n6. Promoción\n7. Calendario',
      '■ Propósito\n- \n\n■ Programa\n- \n\n■ Responsables\n- \n\n■ Presupuesto\n- '],
    ideas: ['Lluvia de ideas', 'Lluvia de ideas',
      '1. Definir el problema\n2. Dar ideas (sin juzgar)\n3. Agrupar y elegir\n4. Próximos pasos',
      '■ Meta\n- \n\n■ Ideas\n- \n\n■ Elegidas y por qué\n- '],
  },
};
export const MEETING_TPLS = ['regular', 'board', 'oneOnOne', 'event', 'ideas'];
const ICON = { regular: 'cal', board: 'users', oneOnOne: 'user', event: 'sparkle', ideas: 'bulb' };
/** { name, title, agenda, body, icon } */
export function meetingTpl(id, lang) {
  const [name, title, agenda, body] = (T[lang] || T.en)[id];
  return { id, name, title, agenda, body, icon: ICON[id] };
}
