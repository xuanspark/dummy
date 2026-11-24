// 通过真实表单输入和按钮保存采集数据，不绕过页面保存逻辑。
(async () => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const button = text => [...document.querySelectorAll('button')].find(item => item.textContent.trim() === text);
  const input = (element, value) => {
    if (!element) throw new Error('未找到表单控件');
    element.value = String(value);
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  const nativeFetch = window.fetch.bind(window);
  const requests = [];
  window.fetch = async (...args) => {
    const started = performance.now();
    const response = await nativeFetch(...args);
    const url = String(args[0]);
    if (args[1]?.method && args[1].method !== 'GET') {
      requests.push({ url, request: args[1], status: response.status,
        response: await response.clone().json(), timestamp: new Date().toISOString(),
        latency_ms: performance.now() - started });
    }
    return response;
  };
  const rows = [];
  try {
    document.querySelectorAll('nav button')[2].click();
    await sleep(600);
    const base = { joints: [0, 0, 90, 0, 0, 0], speed: 5, dwell: 0, hand: 0 };
    const cases = [];
    for (let i = 0; i < 10; i++) cases.push({ id: `GN${i + 1}`, expected: 201,
      ...base, joints: [i, i, 90 + i, -i, i, i], speed: 5 + i, dwell: i * 20, hand: i * 10 });
    [{ joints: [-170, -75, 35, -180, -100, -180] },
      { joints: [170, 90, 180, 180, 100, 180] }, { speed: 100, hand: 100 },
      { dwell: 3600000 }, { speed: 0.1, hand: 0 }].forEach((value, i) =>
      cases.push({ id: `GB${i + 1}`, expected: 201, ...base, ...value }));
    [{ joints: [171, 0, 90, 0, 0, 0] }, { speed: '' }, { dwell: -1 },
      { hand: 101 }, { dwell: 0.5 }].forEach((value, i) =>
      cases.push({ id: `GI${i + 1}`, expected: 422, ...base, ...value }));
    window.confirm = () => true;
    for (const test of cases) {
      button('新建程序').click();
      await sleep(30);
      input(document.querySelector('.program-fields input'), `浏览器-${test.id}`);
      button('添加编辑点').click();
      await sleep(30);
      test.joints.forEach((value, i) => input(document.querySelector(`[aria-label="第1点J${i + 1}"]`), value));
      input(document.querySelector('tbody select'), 'percent');
      await sleep(30);
      input(document.querySelector('[aria-label="手爪开度"]'), test.hand);
      input(document.querySelector('[aria-label="点位速度"]'), test.speed);
      input(document.querySelector('[aria-label="停留时间"]'), test.dwell);
      const before = requests.length;
      button('保存程序').click();
      for (let i = 0; i < 100 && requests.length === before; i++) await sleep(50);
      await sleep(150);
      const response = requests[before];
      const saved = response?.response?.points?.[0];
      const equal = test.expected !== 201 || (JSON.stringify(saved?.joints_deg) === JSON.stringify(test.joints)
        && saved?.speed === test.speed && saved?.dwell_ms === test.dwell && saved?.hand_percent === test.hand);
      rows.push({ input: test, request: response, passed: response?.status === test.expected && equal,
        displayed_message: document.querySelector('[role="status"]')?.textContent || document.querySelector('main')?.innerText.slice(0, 250) });
    }
    return { kind: '真实浏览器表单自动化', rows, requests };
  } finally {
    window.fetch = nativeFetch;
  }
})()
