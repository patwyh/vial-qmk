// ErgoKeeb Firmware Studio - RP2040 MCU Pin Assignment & Conflict Analyzer
const fs = require('fs');
const { resolveKeyboardPaths, readJsonc, readAllConfigText, parseActiveDefine } = require('./keyboard-manager');

const RP2040_PINS = Array.from({ length: 30 }, (_, i) => `GP${i}`);

const PERIPHERAL_DEFS = [
    { key: 'serialTx', macro: 'SERIAL_USART_TX_PIN', label: 'Split UART TX', group: 'Split / USB', sides: ['left', 'right'] },
    { key: 'serialRx', macro: 'SERIAL_USART_RX_PIN', label: 'Split UART RX', group: 'Split / USB', sides: ['left', 'right'] },
    { key: 'usbVbus', macro: 'USB_VBUS_PIN', label: 'USB VBUS Detect', group: 'Split / USB', sides: ['left', 'right'] },
    { key: 'handednessPin', jsonPath: 'split.handedness.pin', label: 'Split Handedness Pin', group: 'Split / USB', sides: ['left', 'right'] },
    { key: 'ws2812Pin', jsonPath: 'ws2812.pin', label: 'WS2812 RGB LED Pin', group: 'Lighting', sides: ['left', 'right'] },
    { key: 'backlightPin', jsonPath: 'backlight.pin', label: 'Backlight PWM Pin', group: 'Lighting', sides: ['left', 'right'] },
    { key: 'spiSck', macro: 'SPI_SCK_PIN', label: 'SPI Clock (SCK)', group: 'SPI / Sensor', sides: ['left', 'right'] },
    { key: 'spiMosi', macro: 'SPI_MOSI_PIN', label: 'SPI MOSI', group: 'SPI / Sensor', sides: ['left', 'right'] },
    { key: 'spiMiso', macro: 'SPI_MISO_PIN', label: 'SPI MISO', group: 'SPI / Sensor', sides: ['left', 'right'] },
    { key: 'spiCs', macro: 'SPI_CS_PIN', label: 'SPI Display CS', group: 'SPI / Sensor', sides: ['left', 'right'] },
    { key: 'pmwCsLeft', macro: 'PMW33XX_CS_PIN', label: 'Trackball CS (Left/Default)', group: 'SPI / Sensor', sides: ['left'] },
    { key: 'pmwCsRight', macro: 'PMW33XX_CS_PIN_RIGHT', label: 'Trackball CS (Right)', group: 'SPI / Sensor', sides: ['right'] },
    { key: 'i2cSda', macro: 'I2C1_SDA_PIN', label: 'I2C1 SDA (OLED)', group: 'I2C / Display', sides: ['left', 'right'] },
    { key: 'i2cScl', macro: 'I2C1_SCL_PIN', label: 'I2C1 SCL (OLED)', group: 'I2C / Display', sides: ['left', 'right'] },
    { key: 'lcdReset', macro: 'LCD_RESET_PIN', label: 'TFT LCD Reset', group: 'I2C / Display', sides: ['left', 'right'] },
    { key: 'lcdDc', macro: 'LCD_DC_PIN', label: 'TFT LCD DC', group: 'I2C / Display', sides: ['left', 'right'] },
    { key: 'lcdBacklight', macro: 'LCD_BACKLIGHT_PIN', label: 'TFT LCD Backlight', group: 'I2C / Display', sides: ['left', 'right'] },
];

function sanitizePinOrEmpty(val) {
    if (val === null || val === undefined || val === '') return '';
    const s = String(val).trim().toUpperCase();
    if (s === 'NO_PIN' || s === 'NULL' || s === 'NONE') return '';
    if (/^GP([0-9]|[12][0-9])$/.test(s)) return s;
    throw new Error(`Invalid RP2040 GPIO pin: "${val}" (expected GP0–GP29 or empty)`);
}

function getNested(obj, dotPath) {
    return dotPath.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : null), obj);
}

function analyzeConflicts(peripherals, matrix) {
    const buildMap = (side) => {
        const usage = {};
        for (const p of RP2040_PINS) usage[p] = [];

        const addUse = (pin, role, category) => {
            if (!pin || !usage[pin]) return;
            usage[pin].push({ role, category });
        };

        for (const def of PERIPHERAL_DEFS) {
            if (!def.sides.includes(side)) continue;
            const pin = peripherals[def.key];
            if (pin) addUse(pin, def.label, def.group);
        }

        if (matrix.type === 'direct') {
            const grid = side === 'left' ? matrix.leftDirect : matrix.rightDirect;
            (grid || []).forEach((row, r) => {
                (row || []).forEach((pin, c) => {
                    if (pin) addUse(pin, `Switch [${r},${c}]`, 'Matrix');
                });
            });
        } else if (matrix.type === 'row_col') {
            const rows = side === 'left' ? matrix.leftRows : matrix.rightRows;
            const cols = side === 'left' ? matrix.leftCols : matrix.rightCols;
            (rows || []).forEach((pin, i) => pin && addUse(pin, `Row ${i}`, 'Matrix'));
            (cols || []).forEach((pin, i) => pin && addUse(pin, `Col ${i}`, 'Matrix'));
        }

        const conflicts = [];
        for (const [pin, uses] of Object.entries(usage)) {
            if (uses.length > 1) {
                // Allow same-group shared backlight pin note (e.g. LCD_BACKLIGHT_PIN == backlight.pin)
                const isKnownShared =
                    uses.length === 2 &&
                    ((uses.some((u) => u.role.includes('Backlight')) && uses.every((u) => u.role.includes('Backlight'))) ||
                        (uses.some((u) => u.role.includes('I2C1')) && uses.some((u) => u.role.includes('SPI'))));
                conflicts.push({
                    side,
                    pin,
                    severity: isKnownShared ? 'warning' : 'error',
                    roles: uses.map((u) => u.role),
                });
            }
        }
        return { usage, conflicts };
    };

    const left = buildMap('left');
    const right = buildMap('right');
    return {
        leftUsage: left.usage,
        rightUsage: right.usage,
        conflicts: [...left.conflicts, ...right.conflicts],
    };
}

function readPinConfiguration(repoRoot, keyboard, keymap) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const configText = readAllConfigText(paths);
    const j = paths.mergedJson || {};

    const peripherals = {};
    for (const def of PERIPHERAL_DEFS) {
        if (def.macro) {
            const raw = parseActiveDefine(configText, def.macro);
            peripherals[def.key] = typeof raw === 'string' && /^GP\d+$/i.test(raw) ? raw.toUpperCase() : '';
        } else if (def.jsonPath) {
            const val = getNested(j, def.jsonPath);
            peripherals[def.key] = typeof val === 'string' ? val.toUpperCase() : '';
        }
    }

    let matrix;
    if (j.matrix_pins?.direct) {
        matrix = {
            type: 'direct',
            diodeDirection: j.diode_direction || 'COL2ROW',
            leftDirect: j.matrix_pins.direct.map((row) => row.map((p) => (p ? String(p).toUpperCase() : ''))),
            rightDirect: (j.split?.matrix_pins?.right?.direct || j.matrix_pins.direct).map((row) =>
                row.map((p) => (p ? String(p).toUpperCase() : ''))
            ),
        };
    } else {
        const leftRows = (j.matrix_pins?.rows || []).map((p) => (p ? String(p).toUpperCase() : ''));
        const leftCols = (j.matrix_pins?.cols || []).map((p) => (p ? String(p).toUpperCase() : ''));
        const rightRows = (j.split?.matrix_pins?.right?.rows || leftRows).map((p) => (p ? String(p).toUpperCase() : ''));
        const rightCols = (j.split?.matrix_pins?.right?.cols || leftCols).map((p) => (p ? String(p).toUpperCase() : ''));
        matrix = {
            type: 'row_col',
            diodeDirection: j.diode_direction || 'COL2ROW',
            leftRows,
            leftCols,
            rightRows,
            rightCols,
        };
    }

    const analysis = analyzeConflicts(peripherals, matrix);
    return {
        keyboard: paths.keyboard,
        processor: j.processor || 'RP2040',
        allPins: RP2040_PINS,
        peripheralDefs: PERIPHERAL_DEFS,
        peripherals,
        matrix,
        ...analysis,
    };
}

function upsertMacroInConfigH(content, macro, pinValue) {
    const regex = new RegExp(`^([ \\t]*#define[ \\t]+${macro}[ \\t]+)([^\\r\\n/]+)(.*)$`, 'm');
    if (pinValue) {
        if (regex.test(content)) {
            return content.replace(regex, `$1${pinValue}$3`);
        }
        // Insert before #include "ergokeeb_generated_config.h" if present, else append
        const includeIdx = content.indexOf('#include "ergokeeb_generated_config.h"');
        const line = `#define ${macro} ${pinValue}\n`;
        if (includeIdx !== -1) {
            return content.slice(0, includeIdx) + line + content.slice(includeIdx);
        }
        return content.trimEnd() + '\n' + line;
    } else {
        // Comment out if cleared
        const activeRegex = new RegExp(`^[ \\t]*#define[ \\t]+${macro}\\b.*$`, 'm');
        if (activeRegex.test(content)) {
            return content.replace(activeRegex, (m) => `// ${m.trim()}`);
        }
        return content;
    }
}

function savePinConfiguration(repoRoot, keyboard, keymap, payload) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const peripherals = payload.peripherals || {};
    const matrix = payload.matrix || {};

    // Validate all peripheral pins first
    const cleanPeripherals = {};
    for (const def of PERIPHERAL_DEFS) {
        if (peripherals[def.key] !== undefined) {
            cleanPeripherals[def.key] = sanitizePinOrEmpty(peripherals[def.key]);
        }
    }

    // 1. Update config.h macros
    let cfgContent = fs.existsSync(paths.configHPath) ? fs.readFileSync(paths.configHPath, 'utf8') : '#pragma once\n';
    for (const def of PERIPHERAL_DEFS) {
        if (def.macro && cleanPeripherals[def.key] !== undefined) {
            cfgContent = upsertMacroInConfigH(cfgContent, def.macro, cleanPeripherals[def.key]);
        }
    }
    fs.writeFileSync(paths.configHPath, cfgContent, 'utf8');

    // 2. Update editable keyboard.json / info.json
    const kbJson = readJsonc(paths.editableKeyboardJsonPath) || {};
    if (cleanPeripherals.ws2812Pin !== undefined) {
        if (cleanPeripherals.ws2812Pin) {
            kbJson.ws2812 = { ...(kbJson.ws2812 || { driver: 'vendor' }), pin: cleanPeripherals.ws2812Pin };
        }
    }
    if (cleanPeripherals.backlightPin !== undefined && cleanPeripherals.backlightPin) {
        kbJson.backlight = { ...(kbJson.backlight || { levels: 5 }), pin: cleanPeripherals.backlightPin };
    }
    if (cleanPeripherals.handednessPin !== undefined && cleanPeripherals.handednessPin) {
        kbJson.split = kbJson.split || { enabled: true };
        kbJson.split.handedness = { pin: cleanPeripherals.handednessPin };
    }

    if (matrix.type === 'direct' && Array.isArray(matrix.leftDirect)) {
        kbJson.matrix_pins = {
            direct: matrix.leftDirect.map((row) =>
                row.map((p) => {
                    const clean = sanitizePinOrEmpty(p);
                    return clean || null;
                })
            ),
        };
        if (Array.isArray(matrix.rightDirect)) {
            kbJson.split = kbJson.split || { enabled: true };
            kbJson.split.matrix_pins = kbJson.split.matrix_pins || {};
            kbJson.split.matrix_pins.right = {
                direct: matrix.rightDirect.map((row) =>
                    row.map((p) => {
                        const clean = sanitizePinOrEmpty(p);
                        return clean || null;
                    })
                ),
            };
        }
    } else if (matrix.type === 'row_col' && Array.isArray(matrix.leftRows) && Array.isArray(matrix.leftCols)) {
        if (matrix.diodeDirection) kbJson.diode_direction = matrix.diodeDirection;
        kbJson.matrix_pins = {
            rows: matrix.leftRows.map((p) => sanitizePinOrEmpty(p)).filter(Boolean),
            cols: matrix.leftCols.map((p) => sanitizePinOrEmpty(p)).filter(Boolean),
        };
        if (Array.isArray(matrix.rightRows) && Array.isArray(matrix.rightCols)) {
            kbJson.split = kbJson.split || { enabled: true };
            kbJson.split.matrix_pins = kbJson.split.matrix_pins || {};
            kbJson.split.matrix_pins.right = {
                rows: matrix.rightRows.map((p) => sanitizePinOrEmpty(p)).filter(Boolean),
                cols: matrix.rightCols.map((p) => sanitizePinOrEmpty(p)).filter(Boolean),
            };
        }
    }

    fs.writeFileSync(paths.editableKeyboardJsonPath, JSON.stringify(kbJson, null, 4) + '\n', 'utf8');
    return readPinConfiguration(repoRoot, keyboard, keymap);
}

module.exports = {
    RP2040_PINS,
    PERIPHERAL_DEFS,
    readPinConfiguration,
    savePinConfiguration,
};
