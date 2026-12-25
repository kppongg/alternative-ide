/* Shared inside the library only. */
#ifndef RX_INTERNAL_H
#define RX_INTERNAL_H
#include "RaptorX42350B.h"
#include <initializer_list>
void rxMotorBegin();
void rxSensorBegin();
void rxServoBegin();
void rxSoundBegin();
void rxMotorApplySettings();
float rxVbatFast();                         // called from the 1 ms timer
int rxAdc(int gpio);                        // chip ADC, safe from the timer and from both cores
extern volatile float rxVbat;
#endif
