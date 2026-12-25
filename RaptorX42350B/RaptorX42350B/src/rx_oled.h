/*
 * Screen SH1107 128x128 (I2C 0x3C / 0x3D) on GP46 SCL, GP47 SDA.
 * Same drawing commands as Adafruit_GFX. display() copies the picture and returns:
 * PIO + DMA send it in the background (about 50 ms), so the robot does not wait.
 */
#ifndef RX_OLED_H
#define RX_OLED_H
#include <Arduino.h>

#ifndef SH110X_WHITE
#define SH110X_BLACK 0
#define SH110X_WHITE 1
#define SH110X_INVERSE 2
#endif
#ifndef WHITE
#define WHITE SH110X_WHITE
#define BLACK SH110X_BLACK
#endif
#ifndef SCREEN_WIDTH
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 128
#endif

class RxOled : public Print {
 public:
  bool begin(uint8_t addr = 0x3C, bool reset = true);   // false = no screen answers
  bool connected() const { return _ok; }
  void setClock(uint32_t hz);                           // default 400000
  void display();
  void clearDisplay();
  bool busy();                                          // true = still sending
  void setRotation(uint8_t r) { _rot = r & 3; }
  uint8_t getRotation() const { return _rot; }
  void setContrast(uint8_t v);
  void invertDisplay(bool on);
  int16_t width() const { return 128; }
  int16_t height() const { return 128; }

  void drawPixel(int16_t x, int16_t y, uint16_t c);
  void drawLine(int16_t x0, int16_t y0, int16_t x1, int16_t y1, uint16_t c);
  void drawFastHLine(int16_t x, int16_t y, int16_t w, uint16_t c) { fillRect(x, y, w, 1, c); }
  void drawFastVLine(int16_t x, int16_t y, int16_t h, uint16_t c) { fillRect(x, y, 1, h, c); }
  void drawRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c);
  void fillRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c);
  void fillScreen(uint16_t c) { fillRect(0, 0, 128, 128, c); }
  void drawCircle(int16_t x, int16_t y, int16_t r, uint16_t c);
  void fillCircle(int16_t x, int16_t y, int16_t r, uint16_t c);
  void drawTriangle(int16_t x0, int16_t y0, int16_t x1, int16_t y1, int16_t x2, int16_t y2, uint16_t c);
  void drawBitmap(int16_t x, int16_t y, const uint8_t *bmp, int16_t w, int16_t h, uint16_t c);
  void drawChar(int16_t x, int16_t y, unsigned char ch, uint16_t c, uint16_t bg, uint8_t size);

  void setCursor(int16_t x, int16_t y) { _cx = x; _cy = y; }
  int16_t getCursorX() const { return _cx; }
  int16_t getCursorY() const { return _cy; }
  void setTextSize(uint8_t s) { _size = s ? s : 1; }
  void setTextColor(uint16_t c) { _fg = _bg = c; }
  void setTextColor(uint16_t c, uint16_t bg) { _fg = c; _bg = bg; }
  void setTextWrap(bool w) { _wrap = w; }
  size_t write(uint8_t c) override;
  using Print::write;
  const uint8_t *getBuffer() const { return _buf; }

 private:
  void command(const uint8_t *c, int n);
  uint8_t _buf[1024 * 2];
  uint8_t _addr = 0x3C, _rot = 0, _size = 1;
  bool _ok = false, _wrap = true;
  int16_t _cx = 0, _cy = 0;
  uint16_t _fg = 1, _bg = 1;
};
extern RxOled OLED;
#endif
