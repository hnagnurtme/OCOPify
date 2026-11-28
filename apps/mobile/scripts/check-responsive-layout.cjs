const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '../src/shared/hooks/responsive-layout.ts');
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const exportsObject = {};
vm.runInNewContext(compiled, { exports: exportsObject });
const { getResponsiveLayout } = exportsObject;

const widths = [320, 360, 375, 390, 393, 412, 414, 430, 440, 667, 844, 932];
const fontScales = [1, 1.15, 1.3, 1.5, 2];
let checks = 0;
for (const width of widths) {
  for (const fontScale of fontScales) {
    for (const gap of [8, 12]) {
      for (const [left, right] of [
        [0, 0],
        [59, 34],
      ]) {
        const layout = getResponsiveLayout(width, fontScale, left, right, gap);
        const occupied = layout.cardWidth * layout.columns + gap * (layout.columns - 1) + 32;
        assert.ok(
          Math.abs(occupied - (width - left - right)) < 0.001,
          'Grid must fill the available width including gaps/padding',
        );
        assert.ok(layout.cardWidth > 0, 'Card width must remain positive');
        assert.ok(
          layout.horizontalCardWidth <= layout.contentWidth,
          'Carousel card must fit even when text is enlarged',
        );
        assert.ok(layout.columns === 1 || layout.columns === 2);
        if (layout.columns === 2)
          assert.ok(
            layout.cardWidth >= 136 * fontScale,
            'Two columns must retain room for readable text',
          );
        if (fontScale === 1 && left === 0 && width <= 440)
          assert.equal(layout.columns, 2, 'Common phone widths retain the two-column design');
        checks += 1;
      }
    }
  }
}
assert.equal(
  getResponsiveLayout(320, 2).columns,
  1,
  'Large accessibility text gets a full-width card',
);
assert.ok(
  getResponsiveLayout(430).cardWidth > getResponsiveLayout(320).cardWidth,
  'Cards grow with the viewport instead of using a fixed width',
);
console.log(`PASS: ${checks} width/font/safe-area/gap combinations; 320–932 logical pixels.`);
