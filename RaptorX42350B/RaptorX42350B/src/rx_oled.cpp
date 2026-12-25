#include "rx_oled.h"
#include "rx_pins.h"
#include <initializer_list>
#include "rx_i2cwave.h"
#include "rx_font.h"
#include "hardware/pio.h"
#include "hardware/dma.h"
#include "hardware/clocks.h"
#include "hardware/gpio.h"

RxOled OLED;

// ------------------------------------------------------------------ PIO: one instruction, "out pindirs, 2"
// A pin direction of 1 pulls the line low, 0 lets the pull-up raise it (open drain).
static const uint16_t waveCode[] = {0x6082};             // out pindirs, 2
static const pio_program_t waveProgram = {.instructions = waveCode, .length = 1, .origin = -1, .pio_version = 0, .used_gpio_ranges = 0};
static PIO wavePio = pio2;
static int waveSm = -1, waveDma = -1;
static uint32_t waveHz = 400000;
static uint32_t waveBuf[5000];
static RxI2cWave wave(waveBuf, 5000);

static void waveWait() {
  while (dma_channel_is_busy(waveDma)) tight_loop_contents();
}
static void waveSend() {
  int words = wave.finish();
  dma_channel_transfer_from_buffer_now(waveDma, waveBuf, words);
}

// Slow, simple I2C with the two GPIO: only asks "is somebody at this address?" before PIO takes the pins
static inline void lineLow(uint pin) { gpio_set_dir(pin, true); busy_wait_us_32(5); }
static inline void lineHigh(uint pin) { gpio_set_dir(pin, false); busy_wait_us_32(5); }
static bool probe(uint8_t addr) {
  const uint scl = RX_PIN_OLED_SCL, sda = RX_PIN_OLED_SDA;
  lineHigh(sda); lineHigh(scl);
  if (!gpio_get(sda) || !gpio_get(scl)) {                // a line held low: free the bus with 9 clocks
    for (int i = 0; i < 9; i++) { lineLow(scl); lineHigh(scl); }
  }
  lineLow(sda); lineLow(scl);
  uint8_t v = addr << 1;
  for (int i = 7; i >= 0; i--) {
    if (v >> i & 1) lineHigh(sda); else lineLow(sda);
    lineHigh(scl); lineLow(scl);
  }
  lineHigh(sda); lineHigh(scl);
  bool ack = !gpio_get(sda);
  lineLow(scl); lineLow(sda); lineHigh(scl); lineHigh(sda);
  return ack;
}

bool RxOled::begin(uint8_t addr, bool) {
  if (waveSm < 0) {
    for (uint pin : {RX_PIN_OLED_SCL, RX_PIN_OLED_SDA}) {
      gpio_init(pin);
      gpio_put(pin, 0);
      gpio_pull_up(pin);
    }
    delay(20);
  } else {
    waveWait();
    delay(2);
  }
  if (waveSm < 0) {
    uint8_t other = addr == 0x3C ? 0x3D : 0x3C;
    if (probe(addr)) _addr = addr;
    else if (probe(other)) _addr = other;
    else return _ok = false;

    pio_set_gpio_base(wavePio, 16);                      // this PIO block sees GP16-GP47
    int offset = pio_add_program(wavePio, &waveProgram);
    waveSm = pio_claim_unused_sm(wavePio, false);
    waveDma = dma_claim_unused_channel(false);
    if (offset < 0 || waveSm < 0 || waveDma < 0) return _ok = false;
    pio_sm_config c = pio_get_default_sm_config();
    sm_config_set_wrap(&c, offset, offset);
    sm_config_set_out_pins(&c, RX_PIN_OLED_SCL, 2);      // bit 0 = SCL, bit 1 = SDA
    sm_config_set_out_shift(&c, true, true, 32);
    sm_config_set_fifo_join(&c, PIO_FIFO_JOIN_TX);
    sm_config_set_clkdiv(&c, (float)clock_get_hz(clk_sys) / (4.0f * waveHz));
    uint64_t both = (1ull << RX_PIN_OLED_SCL) | (1ull << RX_PIN_OLED_SDA);
    pio_sm_init(wavePio, waveSm, offset, &c);
    pio_sm_set_pins_with_mask64(wavePio, waveSm, 0, both);
    pio_sm_set_pindirs_with_mask64(wavePio, waveSm, 0, both);
    pio_gpio_init(wavePio, RX_PIN_OLED_SCL);
    pio_gpio_init(wavePio, RX_PIN_OLED_SDA);
    gpio_pull_up(RX_PIN_OLED_SCL);
    gpio_pull_up(RX_PIN_OLED_SDA);
    pio_sm_set_enabled(wavePio, waveSm, true);

    dma_channel_config d = dma_channel_get_default_config(waveDma);
    channel_config_set_transfer_data_size(&d, DMA_SIZE_32);
    channel_config_set_read_increment(&d, true);
    channel_config_set_write_increment(&d, false);
    channel_config_set_dreq(&d, pio_get_dreq(wavePio, waveSm, true));
    dma_channel_configure(waveDma, &d, &wavePio->txf[waveSm], waveBuf, 0, false);
  }
  _ok = true;
  static const uint8_t init[] = {
      0xAE, 0xD5, 0x51, 0x20, 0x81, 0x4F, 0xAD, 0x8A, 0xA0, 0xC0, 0xDC, 0x00,
      0xD3, 0x00, 0xD9, 0x22, 0xDB, 0x35, 0xA8, 0x7F, 0xA4, 0xA6};
  command(init, sizeof(init));
  clearDisplay();
  display();
  waveWait();
  delay(100);
  static const uint8_t on[] = {0xAF};
  command(on, 1);
  return true;
}

void RxOled::setClock(uint32_t hz) {
  waveHz = constrain(hz, 50000u, 1000000u);
  if (waveSm >= 0) {
    waveWait();
    delay(1);
    pio_sm_set_clkdiv(wavePio, waveSm, (float)clock_get_hz(clk_sys) / (4.0f * waveHz));
  }
}

bool RxOled::busy() { return _ok && dma_channel_is_busy(waveDma); }

void RxOled::command(const uint8_t *c, int n) {
  if (!_ok) return;
  waveWait();
  wave.reset();
  wave.start();
  wave.send(_addr << 1);
  wave.send(0x00);
  for (int i = 0; i < n; i++) wave.send(c[i]);
  wave.stop();
  waveSend();
}

void RxOled::setContrast(uint8_t v) { uint8_t c[] = {0x81, v}; command(c, 2); }
void RxOled::invertDisplay(bool on) { uint8_t c[] = {(uint8_t)(on ? 0xA7 : 0xA6)}; command(c, 1); }

void RxOled::display() {
  if (!_ok) return;
  waveWait();
  wave.reset();
  for (int p = 0; p < 16; p++) {
    wave.start();
    wave.send(_addr << 1);
    wave.send(0x00);
    wave.send(0xB0 + p);
    wave.send(0x10);
    wave.send(0x00);
    wave.stop();
    wave.start();
    wave.send(_addr << 1);
    wave.send(0x40);
    for (int x = 0; x < 128; x++) wave.send(_buf[p * 128 + x]);
    wave.stop();
  }
  waveSend();
}

void RxOled::clearDisplay() { memset(_buf, 0, sizeof(_buf)); }

// ------------------------------------------------------------------ drawing
void RxOled::drawPixel(int16_t x, int16_t y, uint16_t c) {
  if (x < 0 || y < 0 || x > 127 || y > 127) return;
  int16_t t;
  switch (_rot) {
    case 1: t = x; x = 127 - y; y = t; break;
    case 2: x = 127 - x; y = 127 - y; break;
    case 3: t = x; x = y; y = 127 - t; break;
  }
  uint8_t &b = _buf[x + (y >> 3) * 128], m = 1 << (y & 7);
  if (c == SH110X_INVERSE) b ^= m;
  else if (c) b |= m;
  else b &= ~m;
}

void RxOled::fillRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c) {
  for (int j = max(0, (int)y); j < min(128, y + h); j++)
    for (int i = max(0, (int)x); i < min(128, x + w); i++) drawPixel(i, j, c);
}

void RxOled::drawRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c) {
  if (w < 1 || h < 1) return;
  fillRect(x, y, w, 1, c);
  if (h > 1) fillRect(x, y + h - 1, w, 1, c);
  if (h > 2) {
    fillRect(x, y + 1, 1, h - 2, c);
    if (w > 1) fillRect(x + w - 1, y + 1, 1, h - 2, c);
  }
}

void RxOled::drawLine(int16_t x0, int16_t y0, int16_t x1, int16_t y1, uint16_t c) {
  int dx = abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  int dy = -abs(y1 - y0), sy = y0 < y1 ? 1 : -1, e = dx + dy;
  while (true) {
    drawPixel(x0, y0, c);
    if (x0 == x1 && y0 == y1) break;
    int e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}

void RxOled::drawTriangle(int16_t x0, int16_t y0, int16_t x1, int16_t y1, int16_t x2, int16_t y2, uint16_t c) {
  drawLine(x0, y0, x1, y1, c);
  drawLine(x1, y1, x2, y2, c);
  drawLine(x2, y2, x0, y0, c);
}

void RxOled::drawCircle(int16_t x, int16_t y, int16_t r, uint16_t c) {
  for (int dy = -r; dy <= r; dy++)
    for (int dx = -r; dx <= r; dx++) {
      int d = dx * dx + dy * dy;
      if (d <= r * r + r && d > r * r - r) drawPixel(x + dx, y + dy, c);
    }
}

void RxOled::fillCircle(int16_t x, int16_t y, int16_t r, uint16_t c) {
  for (int dy = -r; dy <= r; dy++)
    for (int dx = -r; dx <= r; dx++)
      if (dx * dx + dy * dy <= r * r + r) drawPixel(x + dx, y + dy, c);
}

void RxOled::drawBitmap(int16_t x, int16_t y, const uint8_t *bmp, int16_t w, int16_t h, uint16_t c) {
  int row = (w + 7) / 8;
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++)
      if (bmp[j * row + i / 8] & (0x80 >> (i & 7))) drawPixel(x + i, y + j, c);
}

void RxOled::drawChar(int16_t x, int16_t y, unsigned char ch, uint16_t c, uint16_t bg, uint8_t s) {
  if (ch >= 176) ch++;                                    // same character order as Adafruit_GFX
  for (int i = 0; i < 6; i++) {
    uint8_t line = i < 5 ? font[ch * 5 + i] : 0;
    for (int j = 0; j < 8; j++, line >>= 1) {
      if (line & 1) fillRect(x + i * s, y + j * s, s, s, c);
      else if (bg != c) fillRect(x + i * s, y + j * s, s, s, bg);
    }
  }
}

size_t RxOled::write(uint8_t c) {
  if (c == '\r') return 1;
  if (c == '\n' || (_wrap && _cx + 6 * _size > 128)) { _cx = 0; _cy += 8 * _size; }
  if (c == '\n') return 1;
  drawChar(_cx, _cy, c, _fg, _bg, _size);
  _cx += 6 * _size;
  return 1;
}
