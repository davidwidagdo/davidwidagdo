import { writeFile } from 'node:fs/promises'

const LOGIN = process.env.STATS_LOGIN ?? 'davidwidagdo'
const OUT = new URL('../assets/stats.svg', import.meta.url)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`

async function fetchCalendar(token) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-stats' },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
  })
  const body = await res.json()
  if (!res.ok || body.errors) throw new Error(`GraphQL ${res.status}: ${JSON.stringify(body.errors ?? body)}`)
  return body.data.user.contributionsCollection.contributionCalendar
}

function summarise(calendar) {
  const days = calendar.weeks.flatMap((w) => w.contributionDays)
  let streak = 0
  let longest = 0
  let busiest = days[0]
  for (const day of days) {
    streak = day.contributionCount > 0 ? streak + 1 : 0
    longest = Math.max(longest, streak)
    if (day.contributionCount > busiest.contributionCount) busiest = day
  }
  return {
    total: calendar.totalContributions,
    activeDays: days.filter((d) => d.contributionCount > 0).length,
    longest,
    busiest,
  }
}

const formatDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

const tile = (x, num, unit, note) => `
  <g transform="translate(${x} 12)">
    <rect class="tile" width="195" height="136" rx="10"/>
    <rect class="bar" x="20" y="22" width="28" height="4" rx="2"/>
    <text class="num" x="20" y="72">${num}</text>
    <text class="unit" x="20" y="96">${unit}</text>
    <text class="meta" x="20" y="118">${note}</text>
  </g>`

function render({ total, activeDays, longest, busiest }) {
  const busiestDate = formatDate(busiest.date)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="160" viewBox="0 0 840 160" role="img" aria-labelledby="t">
  <title id="t">GitHub activity, last 12 months: ${total.toLocaleString('en-US')} contributions, ${activeDays} active days, longest streak ${longest} days, busiest day ${busiest.contributionCount} on ${busiestDate}</title>
  <style>
    :root { --bg: #ffffff; --tile: #f6f8fa; --line: #d0d7de; --ink: #1f2328; --muted: #59636e; --accent: #1a7f37; }
    @media (prefers-color-scheme: dark) {
      :root { --bg: #0d1117; --tile: #161b22; --line: #30363d; --ink: #e6edf3; --muted: #9198a1; --accent: #3fb950; }
    }
    .bg { fill: var(--bg); }
    .tile { fill: var(--tile); stroke: var(--line); }
    .bar { fill: var(--accent); }
    .num { fill: var(--ink); font: 700 34px ui-monospace, "JetBrains Mono", monospace; letter-spacing: -1px; }
    .unit { fill: var(--accent); font: 600 13px system-ui, -apple-system, sans-serif; letter-spacing: .4px; text-transform: uppercase; }
    .meta { fill: var(--muted); font: 400 12px ui-monospace, "JetBrains Mono", monospace; }
  </style>
  <rect class="bg" width="840" height="160" rx="12"/>${[
    tile(12, total.toLocaleString('en-US'), 'contributions', 'last 12 months'),
    tile(219, activeDays, 'active days', 'last 12 months'),
    tile(426, longest, 'day streak', 'longest run'),
    tile(633, busiest.contributionCount, 'busiest day', busiestDate),
  ].join('')}
</svg>
`
}

const token = process.env.GITHUB_TOKEN
if (!token) throw new Error('GITHUB_TOKEN is required')
await writeFile(OUT, render(summarise(await fetchCalendar(token))))
