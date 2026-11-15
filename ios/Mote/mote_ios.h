#ifndef MOTE_IOS_H
#define MOTE_IOS_H
#include <TargetConditionals.h>
#include <stddef.h>
#include <stdint.h>

#if TARGET_OS_SIMULATOR
const char *mote_ios_probe_documents(void);
#endif

__attribute__((noreturn)) void mote_ios_main(void);
void mote_ios_attach_view(void *view);
void mote_ios_accessibility_publish(const uint8_t *bytes, size_t length);
void mote_ios_accessibility_action(uint64_t id, uint8_t kind);
void mote_ios_text_input_publish(const uint8_t *bytes, size_t length);
void mote_ios_text_input_update(uint64_t id, const uint8_t *bytes, size_t length,
                                size_t selection_start, size_t selection_end);
void mote_ios_text_input_return(uint64_t id);
void mote_ios_text_input_repaint(void);
void mote_ios_appearance_attach(void *view);
uint8_t mote_ios_appearance(void);
void *mote_ios_appearance_observe(void (*changed)(void));
void mote_ios_appearance_remove(void *observer);
uint8_t mote_ios_reduce_motion_enabled(void);
void *mote_ios_motion_observe(void (*changed)(void));
void mote_ios_motion_remove(void *observer);
typedef struct {
    double top;
    double left;
    double bottom;
    double right;
} MoteInsets;
MoteInsets mote_ios_safe_area(void);
double mote_ios_keyboard_inset(void);

#endif
