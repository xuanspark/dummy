/** 只读取仓库硬件BOM，解析自带解压库，保留源文件及其哈希。 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../../../..');
const boards = [
  ['主控板', '1.Hardware/ref-controller/REF-Base.html'],
  ['35电机板', '1.Hardware/motor35/Motor-35.html'],
  ['42电机板', '1.Hardware/motor42/Motor-42.html'],
];
const results = [];

for (const [name, relative] of boards) {
  const bytes = fs.readFileSync(path.join(root, relative));
  const source = bytes.toString('utf8');
  const library = source.split(/\r?\n/).find(line => line.startsWith('var LZString='));
  const compressed = source.match(/var pcbdata = JSON\.parse\(LZString\.decompressFromBase64\("([A-Za-z0-9+/=]+)"\)\)/);
  if (!library || !compressed) {
    throw new Error(`无法定位硬件BOM数据：${relative}`);
  }
  const context = vm.createContext({});
  vm.runInContext(library, context, { timeout: 3000 });
  // 在隔离上下文中仅执行原文件自带解压函数，不运行页面或访问设备。
  context.encoded = compressed[1];
  const decoded = vm.runInContext('LZString.decompressFromBase64(encoded)', context, { timeout: 3000 });
  const data = JSON.parse(decoded);
  results.push({
    board: name,
    source: relative,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    metadata: data.metadata,
    bom: data.bom,
    fields: data.fields,
    components: data.footprints.map(item => ({
      ref: item.ref,
      value: item.val,
      layer: item.layer,
      fields: item.fields,
    })),
  });
}

fs.writeFileSync(path.join(__dirname, '硬件BOM解析.json'), JSON.stringify(results, null, 2) + '\n', 'utf8');
for (const result of results) {
  console.log(JSON.stringify({
    board: result.board,
    componentCount: result.components.length,
    keyParts: result.bom.both.filter(row => /STM32|MT6816|TB67|SN65|SY8089|ESP32|CP2102|TACT|DSHP/.test(row[1])),
  }));
}
