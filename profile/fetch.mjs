// Reads public GitHub data with the GraphQL API and saves it to profile/data/github.json.
//   GITHUB_TOKEN=... node profile/fetch.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set, so nothing was fetched. The cards will use sample data.');
  process.exit(0);
}
const { username } = JSON.parse(await readFile(join(root, 'profile/config.json'), 'utf8'));

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

// 1. The profile, the past year's calendar, PR and issue counts.
const { user } = await gql(
  `query($login: String!) {
    user(login: $login) {
      login name createdAt avatarUrl(size: 460)
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }`,
  { login: username },
);
if (!user) throw new Error(`No GitHub user called ${username}`);

// 2. Commits, all time: one contributions query per year since the account was made.
const firstYear = new Date(user.createdAt).getUTCFullYear();
const thisYear = new Date().getUTCFullYear();
const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => firstYear + i);
const yearly = await gql(
  `query($login: String!) { user(login: $login) { ${years
    .map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { totalCommitContributions restrictedContributionsCount }`)
    .join(' ')} } }`,
  { login: username },
);
const commits = years.reduce((a, y) => a + yearly.user[`y${y}`].totalCommitContributions, 0);

// 3. Public repos they own (not forks): stars and language sizes.
const repos = [];
let after = null;
do {
  const { user: page } = await gql(
    `query($login: String!, $after: String) {
      user(login: $login) {
        repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            name stargazerCount
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
          }
        }
      }
    }`,
    { login: username, after },
  );
  repos.push(...page.repositories.nodes);
  after = page.repositories.pageInfo.hasNextPage ? page.repositories.pageInfo.endCursor : null;
} while (after);

const sizes = new Map();
for (const r of repos)
  for (const e of r.languages.edges) {
    const cur = sizes.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 };
    cur.size += e.size;
    sizes.set(e.node.name, cur);
  }

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const cal = user.contributionsCollection.contributionCalendar;
const days = cal.weeks
  .flatMap((w) => w.contributionDays)
  .map((d) => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] ?? 0 }))
  .sort((a, b) => a.date.localeCompare(b.date));

const out = {
  login: user.login,
  name: user.name,
  fetchedAt: new Date().toISOString(),
  totals: {
    commits,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((a, r) => a + r.stargazerCount, 0),
    repos: repos.length,
    followers: user.followers.totalCount,
  },
  calendar: { total: cal.totalContributions, days },
  languages: [...sizes.values()].sort((a, b) => b.size - a.size),
  repos: repos.map((r) => ({ name: r.name, stars: r.stargazerCount })),
};
await mkdir(join(root, 'profile/data'), { recursive: true });
// The profile picture, used for the header when there is no profile/photo.jpg.
const avatar = await fetch(user.avatarUrl);
if (avatar.ok) await writeFile(join(root, 'profile/data/avatar'), Buffer.from(await avatar.arrayBuffer()));
else console.warn(`Could not download the profile picture: ${avatar.status}`);
await writeFile(join(root, 'profile/data/github.json'), JSON.stringify(out, null, 2));
console.log(`Saved ${days.length} days, ${repos.length} repos and ${sizes.size} languages to profile/data/github.json.`);
