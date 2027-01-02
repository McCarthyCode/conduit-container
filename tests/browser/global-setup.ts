import { request } from '@playwright/test';
import { lookup } from 'node:dns/promises';
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';

const DEMO_API = 'api.realworld.show';

/** Stops the run unless our own stack is all that the tests can reach. */
async function checkIsolation() {
  // The demo API's name has to lead to the gateway and nowhere else.
  const addresses = async (name: string) =>
    (await lookup(name, { all: true })).map(({ address }) => address).sort().join(' ');
  const gateway = await addresses('gateway');
  const demoApi = await addresses(DEMO_API);
  if (demoApi !== gateway) {
    throw new Error(`${DEMO_API} is ${demoApi}, not our gateway (${gateway}).`);
  }

  // Without a default route, no other address outside can be reached either.
  const routes = readFileSync('/proc/net/route', 'utf8').trim().split('\n').slice(1);
  if (routes.some(route => route.split('\t')[1] === '00000000')) {
    throw new Error('The network of the tests has a route to the internet.');
  }

  // Try it too, with public DNS servers, whose addresses need no lookup.
  for (const host of ['1.1.1.1', '2606:4700:4700::1111']) {
    const reached = await new Promise<boolean>(resolve => {
      const socket = connect({ host, port: 443, timeout: 3_000 });
      const finish = (result: boolean) => {
        socket.destroy();
        resolve(result);
      };
      socket.on('connect', () => finish(true));
      socket.on('error', () => finish(false));
      socket.on('timeout', () => finish(false));
    });
    if (reached) throw new Error(`The tests can reach the internet (${host}).`);
  }
  console.log(`Isolated: ${DEMO_API} is our gateway (${gateway}), and there is no route out.`);
}

/**
 * Adds what the suite expects to find on the demo API: the user johndoe, and
 * articles by more than one author, with tags and comments.
 */
async function addDemoData() {
  const api = await request.newContext({
    baseURL: `https://${DEMO_API}`,
    ignoreHTTPSErrors: true,
  });
  const post = async (path: string, data: object, token?: string) => {
    const response = await api.post(`/api${path}`, {
      data,
      headers: token ? { Authorization: `Token ${token}` } : {},
    });
    if (!response.ok()) {
      throw new Error(`POST ${path}: ${response.status()} ${await response.text()}`);
    }
    return response.json();
  };

  const tokens: string[] = [];
  for (const username of ['johndoe', 'janedoe']) {
    const { user } = await post('/users', {
      user: { username, email: `${username}@example.com`, password: 'password123' },
    });
    tokens.push(user.token);
  }
  for (let i = 1; i <= 12; i++) {
    const { article } = await post('/articles', {
      article: {
        title: `Demo article ${i}`,
        description: 'An article that was there before the tests',
        body: 'Some text.',
        tagList: ['demo', 'welcome'],
      },
    }, tokens[i % 2]);
    await post(`/articles/${article.slug}/comments`, {
      comment: { body: 'A comment that was there before the tests' },
    }, tokens[(i + 1) % 2]);
  }
  await api.dispose();
}

export default async function globalSetup() {
  await checkIsolation();
  await addDemoData();
}
