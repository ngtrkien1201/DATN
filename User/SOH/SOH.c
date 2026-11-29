#include "SOH.h"
#include "BatteryConfig.h"
#include <math.h>
#include <string.h>

/* Trang Flash cuối cùng (Page 63) của STM32F103C8 (64KB Flash: 0x08000000 - 0x0800FFFF) */
#define SOH_FLASH_PAGE_ADDR   0x0800FC00U
#define SOH_FLASH_MAGIC       0x534F4831U /* "SOH1" */
#define SOH_FLASH_CHECKSUM_K  0xA5A55A5AU
#define SOH_SAVE_DELTA_AH     0.02f       /* Ghi Flash mỗi 0.02Ah đã xả để bảo vệ tuổi thọ Flash */

typedef struct
{
    uint32_t magic;
    uint32_t total_discharged_ah_bits;
    uint32_t soh_percent_bits;
    uint32_t checksum;
} SOH_FlashRecord_t;

SOH_t BatterySOH;
static float s_last_saved_ah = 0.0f;
static volatile uint8_t s_reset_soh_pending = 0U;

static uint32_t SOH_FloatToU32(float val)
{
    uint32_t bits = 0U;
    memcpy(&bits, &val, sizeof(bits));
    return bits;
}

static float SOH_U32ToFloat(uint32_t bits)
{
    float val = 0.0f;
    memcpy(&val, &bits, sizeof(val));
    return val;
}

static uint32_t SOH_ComputeChecksum(const SOH_FlashRecord_t *rec)
{
    return rec->magic ^ rec->total_discharged_ah_bits ^ rec->soh_percent_bits ^ SOH_FLASH_CHECKSUM_K;
}

static void SOH_Recalculate(void)
{
    float capacity_ah = BatteryConfig.Capacity_Ah;
    if (capacity_ah <= 0.0f) capacity_ah = 2.0f;

    BatterySOH.Cycles = BatterySOH.Total_Discharged_Ah / capacity_ah;
    float degradation_factor = (BatterySOH.Cycles / 500.0f) * 20.0f;
    BatterySOH.SOH_Percent = 100.0f - degradation_factor;

    if (BatterySOH.SOH_Percent > 100.0f) BatterySOH.SOH_Percent = 100.0f;
    if (BatterySOH.SOH_Percent < 0.0f)   BatterySOH.SOH_Percent = 0.0f;
}

void SOH_SaveToFlash(void)
{
    SOH_FlashRecord_t rec;
    rec.magic = SOH_FLASH_MAGIC;
    rec.total_discharged_ah_bits = SOH_FloatToU32(BatterySOH.Total_Discharged_Ah);
    rec.soh_percent_bits = SOH_FloatToU32(BatterySOH.SOH_Percent);
    rec.checksum = SOH_ComputeChecksum(&rec);

    FLASH_EraseInitTypeDef eraseInit = {0};
    uint32_t pageError = 0U;
    uint32_t words[4];
    memcpy(words, &rec, sizeof(words));

    if (HAL_FLASH_Unlock() != HAL_OK)
    {
        return;
    }

    eraseInit.TypeErase   = FLASH_TYPEERASE_PAGES;
    eraseInit.Banks       = FLASH_BANK_1;
    eraseInit.PageAddress = SOH_FLASH_PAGE_ADDR;
    eraseInit.NbPages     = 1U;

    if (HAL_FLASHEx_Erase(&eraseInit, &pageError) == HAL_OK)
    {
        uint8_t ok = 1U;
        for (uint32_t i = 0U; i < 4U; i++)
        {
            if (HAL_FLASH_Program(FLASH_TYPEPROGRAM_WORD, SOH_FLASH_PAGE_ADDR + (i * 4U), (uint64_t)words[i]) != HAL_OK)
            {
                ok = 0U;
                break;
            }
        }
        if (ok)
        {
            s_last_saved_ah = BatterySOH.Total_Discharged_Ah;
        }
    }

    HAL_FLASH_Lock();
}

void SOH_Init(void)
{
    SOH_FlashRecord_t rec;
    memcpy(&rec, (const void *)SOH_FLASH_PAGE_ADDR, sizeof(rec));

    if (rec.magic == SOH_FLASH_MAGIC && rec.checksum == SOH_ComputeChecksum(&rec))
    {
        float saved_ah  = SOH_U32ToFloat(rec.total_discharged_ah_bits);
        float saved_soh = SOH_U32ToFloat(rec.soh_percent_bits);

        if (isfinite(saved_ah) && saved_ah >= 0.0f && isfinite(saved_soh) && saved_soh >= 0.0f && saved_soh <= 100.0f)
        {
            BatterySOH.Total_Discharged_Ah = saved_ah;
            SOH_Recalculate();
            s_last_saved_ah = saved_ah;
            return;
        }
    }

    BatterySOH.Total_Discharged_Ah = 0.0f;
    BatterySOH.Cycles = 0.0f;
    BatterySOH.SOH_Percent = 100.0f;
    s_last_saved_ah = 0.0f;
}

void SOH_RequestReset(void)
{
    s_reset_soh_pending = 1U;
}

void SOH_Reset(void)
{
    s_reset_soh_pending = 0U;
    BatterySOH.Total_Discharged_Ah = 0.0f;
    BatterySOH.Cycles = 0.0f;
    BatterySOH.SOH_Percent = 100.0f;
    s_last_saved_ah = 0.0f;
    SOH_SaveToFlash();
}

void SOH_Update(float current, float dt)
{
    if (s_reset_soh_pending)
    {
        SOH_Reset();
    }

    // Chỉ tích lũy khi pin đang xả (dòng > 0 theo chiều INA219)
    if (current > 0.01f && dt > 0.0f)
    {
        float discharged_ah = (current * dt) / 3600.0f;
        BatterySOH.Total_Discharged_Ah += discharged_ah;
    }

    SOH_Recalculate();

    // Chỉ ghi xuống Flash khi lượng xả tăng thêm tối thiểu SOH_SAVE_DELTA_AH
    if ((BatterySOH.Total_Discharged_Ah - s_last_saved_ah) >= SOH_SAVE_DELTA_AH)
    {
        SOH_SaveToFlash();
    }
}

float SOH_Get(void)
{
    return BatterySOH.SOH_Percent;
}
