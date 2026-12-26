import type { Translated } from '../types';
import type { insights as english } from '../en/insights';

export const insights: Translated<typeof english> = {
  'story.made': { one: '{names} ganó {amount}.', other: '{names} ganaron {amount}.' },
  'story.mostlyOne': 'La mayor parte de tu ganancia viene de una sola tenencia: {name}.',
  'story.down': '{name} acumula una pérdida de {amount}.',
  'story.lost': '{name} perdió {amount}.',
  'story.index.less': 'La misma plata en un fondo indexado mundial valdría {amount} menos hoy, antes de comisiones e impuestos.',
  'story.index.more': 'La misma plata en un fondo indexado mundial valdría {amount} más hoy, antes de comisiones e impuestos.',
  'story.index.same': 'La misma plata en un fondo indexado mundial valdría más o menos lo mismo hoy, antes de comisiones e impuestos.',

  'goals.section': 'Tu mes',
  'goals.label.keep': 'Lo que te queda',
  'goals.label.pays': 'Lo que podría pagar tu portfolio',
  'goals.unit.month': 'por mes',
  'goals.unit.short': 'de menos por mes',
  'goals.keep.share': '{percent}% de tus ingresos, después de los costos fijos',
  'goals.shortfall.note': 'Tus costos fijos superan tus ingresos.',
  'goals.pays.unit': 'por mes con un {yield}% anual',
  'goals.pays.target': 'de tu objetivo de {amount} por mes',
  'goals.pays.covers': '{percent}% de tus costos de vida mensuales',
  'goals.pays.shareUnit': 'de tus costos de vida mensuales',
  'goals.pays.yearAhead': 'Un año de lo que te queda podría sumar unos {amount} por mes.',
  'goals.prompt': 'Sumá dónde vivís y cuánto ganás para ver qué podría cubrir tu portfolio.',
  'goals.promptAction': 'Contanos sobre vos',
  'goals.more': 'Más en tu perfil',

  'payout.label': 'Podría pagar por mes',
  'payout.yield': 'con un {yield}% anual',
  'payout.help': 'Tu valor total al {yield}% anual, repartido en 12 meses: {capital} × {yield}% ÷ 12 = {amount}. El {yield}% es un supuesto, igual para todos, antes de impuestos. Es una estimación, no una promesa.',

  'sections.move': 'Mover {name}',
  'sections.hint': 'Arrastrá, o usá las flechas arriba y abajo.',
  'sections.moved': '{name}, ahora {place} de {total}.',
  'sections.notSaved': 'No se guardó el nuevo orden. Revisá tu conexión y probá de nuevo.',
  'sections.cashAndAllocation': 'Efectivo y distribución',

  'firstSteps.section': 'Primeros pasos',
  'firstSteps.have.question': '¿Qué tenés hoy?',
  'firstSteps.have.note': 'Empezá por una cosa. El resto puede esperar.',
  'firstSteps.have.costs': 'Tus costos fijos suman {amount} por mes.',
  'firstSteps.investment': 'Una inversión',
  'firstSteps.cash': 'Efectivo',
  'firstSteps.skip': 'Saltear por ahora',
  'firstSteps.saved': 'Guardado. Calculando tu total…',
  'firstSteps.milestone.have': 'Lo que tenés',
  'firstSteps.month.lead': 'Con tres preguntas ves cuánto de tu mes podría cubrir tu portfolio.',
  'firstSteps.month.leadInvestment': '{name} ya está. Con tres preguntas ves cuánto de tu mes podría cubrir.',
  'firstSteps.month.leadCash': 'Tu efectivo ya está. Con tres preguntas ves cuánto de tu mes podría cubrir.',
  'firstSteps.skipped.month': 'Salteado: tu mes',
  'firstSteps.add': 'Agregar',

  'homeError.title': 'No pudimos cargar tu portfolio',
  'homeError.body': 'No se perdió nada. Revisá tu conexión y probá de nuevo.',
  'homeError.retry': 'Probar de nuevo',

};
