const STAGE_ORDER = ['observe', 'imitate', 'independent', 'mastered']
const STAGE_LABELS = { observe: '观察', imitate: '模仿', independent: '独立', mastered: '精通' }
const STAGE_COLORS = ['#93c5fd', '#60a5fa', '#3b82f6', '#1d4ed8']

function renderDoughnut(canvasId, distribution) {
  new Chart(document.getElementById(canvasId), {
    type: 'doughnut',
    data: {
      labels: STAGE_ORDER.map((s) => STAGE_LABELS[s]),
      datasets: [{ data: STAGE_ORDER.map((s) => distribution[s] ?? 0), backgroundColor: STAGE_COLORS }],
    },
  })
}

function renderStackedBar(canvasId, labels, distributions) {
  new Chart(document.getElementById(canvasId), {
    type: 'bar',
    data: {
      labels,
      datasets: STAGE_ORDER.map((stage, i) => ({
        label: STAGE_LABELS[stage],
        data: distributions.map((d) => d[stage] ?? 0),
        backgroundColor: STAGE_COLORS[i],
      })),
    },
    options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } },
  })
}

async function main() {
  const report = await fetch('/api/mastery-distribution').then((res) => res.json())

  renderDoughnut('overall-chart', report.overall)
  renderStackedBar(
    'subject-chart',
    report.bySubject.map((s) => s.subject),
    report.bySubject.map((s) => s.distribution)
  )
  renderStackedBar(
    'persona-chart',
    report.byPersona.map((p) => p.personaName),
    report.byPersona.map((p) => p.distribution)
  )
}

main()
