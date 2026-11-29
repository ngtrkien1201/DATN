#ifndef __SOH_H
#define __SOH_H

#include "main.h"

typedef struct
{
    float Total_Discharged_Ah; // Tổng dung lượng đã xả tích lũy
    float Cycles;              // Số chu kỳ sạc/xả tương đương
    float SOH_Percent;         // % Sức khỏe của pin (100% -> 0%)
} SOH_t;

extern SOH_t BatterySOH;

/* Khởi tạo SOH (Đọc từ Flash nội của STM32, mặc định 100% nếu chưa có dữ liệu) */
void SOH_Init(void);

/* Cập nhật SOH dựa trên dòng điện xả (Nên gọi cùng tần số với SOC_UpdateCC) */
void SOH_Update(float current, float dt);

/* Lấy giá trị SOH hiện tại */
float SOH_Get(void);

/* Đặt cờ yêu cầu reset SOH (an toàn khi gọi từ ngắt UART RX) */
void SOH_RequestReset(void);

/* Xóa/đặt lại SOH về 100% và lưu xuống Flash */
void SOH_Reset(void);

/* Lưu trạng thái SOH hiện tại xuống Flash */
void SOH_SaveToFlash(void);

#endif
