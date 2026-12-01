/* USER CODE BEGIN Header */
/**
  ******************************************************************************
  * @file           : main.c
  * @brief          : Main program body
  ******************************************************************************
  * @attention
  *
  * Copyright (c) 2026 STMicroelectronics.
  * All rights reserved.
  *
  * This software is licensed under terms that can be found in the LICENSE file
  * in the root directory of this software component.
  * If no LICENSE file comes with this software, it is provided AS-IS.
  *
  ******************************************************************************
  */
/* USER CODE END Header */
/* Includes ------------------------------------------------------------------*/
#include "main.h"

/* Private includes ----------------------------------------------------------*/
/* USER CODE BEGIN Includes */
#include "INA219.h"
#include "Battery.h"
#include "Temperature.h"
#include "BatteryConfig.h"
#include "SOH.h"
#include <math.h>
#include <stdio.h>
#include <string.h>
#include "st7789.h"
#include "fonts.h"
#include "ui_dashboard.h"
/* USER CODE END Includes */

/* Private typedef -----------------------------------------------------------*/
/* USER CODE BEGIN PTD */

/* USER CODE END PTD */

/* Private define ------------------------------------------------------------*/
/* USER CODE BEGIN PD */

/* USER CODE END PD */

/* Private macro -------------------------------------------------------------*/
/* USER CODE BEGIN PM */

/* USER CODE END PM */

/* Private variables ---------------------------------------------------------*/
ADC_HandleTypeDef hadc1;
ADC_HandleTypeDef hadc2;
DMA_HandleTypeDef hdma_adc1;

I2C_HandleTypeDef hi2c1;

SPI_HandleTypeDef hspi1;

TIM_HandleTypeDef htim2;

UART_HandleTypeDef huart1;

/* USER CODE BEGIN PV */
INA219_t ina219;
uint8_t rxData;
char rxBuffer[50];
uint8_t rxIndex = 0;
uint16_t adc_buffer[5]; // [0]=Temp, [1]=V1, [2]=V2, [3]=V3, [4]=V4
static char txBuff[512];
static char jsonBuff[320];
static char statusStr[20];
static int s_demo_mosfet_override = -1; // -1: Tu dong (theo cam bien), 0: Ep ngat, 1: Ep bat
static uint8_t s_ocp_latched = 0;       // Chot su co qua dong (1: Da qua dong, ngat luon)
static char s_ocp_reason[40] = "";
/* USER CODE END PV */

/* Private function prototypes -----------------------------------------------*/
void SystemClock_Config(void);
static void MX_GPIO_Init(void);
static void MX_DMA_Init(void);
static void MX_ADC1_Init(void);
static void MX_I2C1_Init(void);
static void MX_TIM2_Init(void);
static void MX_USART1_UART_Init(void);
static void MX_SPI1_Init(void);
static void MX_ADC2_Init(void);
/* USER CODE BEGIN PFP */
/* USER CODE END PFP */

/* Private user code ---------------------------------------------------------*/
/* USER CODE BEGIN 0 */
static void I2C1_BusReset(void)
{
    GPIO_InitTypeDef GPIO_InitStruct = {0};

    // 1. Force Reset ngoại vi I2C1 (giải phóng cờ BUSY phần cứng)
    __HAL_RCC_I2C1_FORCE_RESET();
    HAL_Delay(2);
    __HAL_RCC_I2C1_RELEASE_RESET();

    // 2. Cấu hình tạm PB6 (SCL) và PB7 (SDA) là Output Open-Drain có pull-up
    __HAL_RCC_GPIOB_CLK_ENABLE();
    GPIO_InitStruct.Pin = GPIO_PIN_6 | GPIO_PIN_7;
    GPIO_InitStruct.Mode = GPIO_MODE_OUTPUT_OD;
    GPIO_InitStruct.Pull = GPIO_PULLUP;
    GPIO_InitStruct.Speed = GPIO_SPEED_FREQ_HIGH;
    HAL_GPIO_Init(GPIOB, &GPIO_InitStruct);

    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6 | GPIO_PIN_7, GPIO_PIN_SET);
    HAL_Delay(1);

    // 3. Nhấp 9 xung clock trên SCL để nhả slave nếu slave đang kéo SDA ở mức thấp
    for (int i = 0; i < 9; i++)
    {
        HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_RESET);
        for (volatile int d = 0; d < 100; d++);
        HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_SET);
        for (volatile int d = 0; d < 100; d++);
    }

    // 4. Phát tín hiệu STOP (SCL cao, kéo SDA từ thấp lên cao)
    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_7, GPIO_PIN_RESET);
    for (volatile int d = 0; d < 100; d++);
    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_SET);
    for (volatile int d = 0; d < 100; d++);
    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_7, GPIO_PIN_SET);
    HAL_Delay(2);
}
/* USER CODE END 0 */

/**
  * @brief  The application entry point.
  * @retval int
  */
int main(void)
{

  /* USER CODE BEGIN 1 */

  /* USER CODE END 1 */

  /* MCU Configuration--------------------------------------------------------*/

  /* Reset of all peripherals, Initializes the Flash interface and the Systick. */
  HAL_Init();

  /* USER CODE BEGIN Init */

  /* USER CODE END Init */

  /* Configure the system clock */
  SystemClock_Config();

  /* USER CODE BEGIN SysInit */

  /* USER CODE END SysInit */

  /* Initialize all configured peripherals */
  MX_GPIO_Init();
  MX_DMA_Init();
  MX_ADC1_Init();
  MX_I2C1_Init();
  MX_TIM2_Init();
  MX_USART1_UART_Init();
  MX_SPI1_Init();
  MX_ADC2_Init();
  /* USER CODE BEGIN 2 */
    /* One-shot I2C scan: print responding 7-bit addresses on USART1. */
    {
        char scanMsg[40];
        uint8_t found = 0U;
        int scanLen = snprintf(scanMsg, sizeof(scanMsg), "Battery: I2C1 scan start\r\n");
        HAL_UART_Transmit(&huart1, (uint8_t *)scanMsg, (uint16_t)scanLen, 1000);

        for (uint8_t addr = 1U; addr < 127U; addr++)
        {
            if (HAL_I2C_IsDeviceReady(&hi2c1, (uint16_t)(addr << 1), 2U, 10U) == HAL_OK)
            {
                scanLen = snprintf(scanMsg, sizeof(scanMsg), "Battery: I2C ACK 0x%02X\r\n", addr);
                HAL_UART_Transmit(&huart1, (uint8_t *)scanMsg, (uint16_t)scanLen, 1000);
                found++;
            }
        }

        if (found == 0U)
        {
            scanLen = snprintf(scanMsg, sizeof(scanMsg), "Battery: No I2C devices found\r\n");
            HAL_UART_Transmit(&huart1, (uint8_t *)scanMsg, (uint16_t)scanLen, 1000);
        }
        else
        {
            scanLen = snprintf(scanMsg, sizeof(scanMsg), "Battery: I2C scan done (%u)\r\n", found);
            HAL_UART_Transmit(&huart1, (uint8_t *)scanMsg, (uint16_t)scanLen, 1000);
        }
    }

    BatteryConfig_Init(); // Khởi tạo Database pin (Phả gọi trước Battery_Init)
	Battery.INA219Ready = INA219_Init(&ina219, &hi2c1, INA219_ADDRESS);
	Battery_Init(&ina219);

	Temperature_Init(&hadc1);
	
	ST7789_Init();
	ST7789_InvertColors(0); // Đảo ngược màu sắc (0 = tắt Inversion, sửa lỗi màu đen thành trắng)
	HAL_GPIO_WritePin(TFT_BLK_GPIO_Port, TFT_BLK_Pin, GPIO_PIN_SET); // Bật đèn nền màn hình
	HAL_Delay(50);
	UI_InitDashboard();
	
	// Khởi động ngắt nhận UART (RX) để lắng nghe cấu hình từ bên ngoài
	HAL_UART_Receive_IT(&huart1, &rxData, 1);
	
	// Hiệu chuẩn ADC nội trước khi kích hoạt DMA
	HAL_ADCEx_Calibration_Start(&hadc1);
	
	// Khởi động lấy mẫu ADC bằng DMA
	HAL_ADC_Start_DMA(&hadc1, (uint32_t*)adc_buffer, 5);
  /* USER CODE END 2 */

  /* Infinite loop */
  /* USER CODE BEGIN WHILE */
  while (1)
  {
    /* USER CODE END WHILE */

    /* USER CODE BEGIN 3 */
		Battery_Update();
    Temperature_Update();

    // ==========================================================
    // THUAT TOAN MACH BAO VE BMS (DIEU KHIEN MOSFET PB0)
    // ==========================================================
    uint8_t bms_fault = 0;
    char fault_reason[40] = "NORMAL";

    // 0. Kiem tra neu dang bi chot khoa boi su co Qua Dong (OCP Latch)
    if (s_ocp_latched)
    {
        bms_fault = 1;
        snprintf(fault_reason, sizeof(fault_reason), "%s", s_ocp_reason);
        UI_UpdateEdgeAI(3, 99.5f); // Duy tri giao dien canh bao do
    }

    /* Fail safe on missing core electrical measurements. */
    if (!bms_fault && (!Battery.INA219Ready || !Battery.BusReadOK || !Battery.CurrentReadOK))
    {
        bms_fault = 1;
        snprintf(fault_reason, sizeof(fault_reason), "SENSOR ERROR");
    }

    // 1. Bao ve Thap ap (UVP): Ngat neu co Cell < MinVoltage (mac dinh 2.75V)
    for (int i = 0; !bms_fault && i < 4; i++)
    {
        // Neu Cell < MinVoltage (ke ca 0.00V khi rut day / dut day) -> Phai coi la LOI NGUY HIEM va NGAT!
        if (Battery.CellVoltage[i] < BatteryConfig.MinVoltage)
        {
            bms_fault = 1;
            snprintf(fault_reason, sizeof(fault_reason), "UVP Cell %d (%.2fV)", i + 1, Battery.CellVoltage[i]);
            break;
        }
    }

    // 2. Bao ve Qua ap (OVP): Ngat neu co Cell > MaxVoltage + 0.05V (4.25V)
    if (!bms_fault)
    {
        for (int i = 0; i < 4; i++)
        {
            if (Battery.CellVoltage[i] > BatteryConfig.MaxVoltage)
            {
                bms_fault = 1;
                snprintf(fault_reason, sizeof(fault_reason), "OVP Cell %d (%.2fV)", i + 1, Battery.CellVoltage[i]);
                break;
            }
        }
    }

    // 3. Bao ve Qua nhiet (OTP): Ngat neu nhiet do > 55 do C
    if (!bms_fault && Temp.Voltage > 0.05f && Temp.Temperature > 50.0f)
    {
        bms_fault = 1;
        snprintf(fault_reason, sizeof(fault_reason), "OTP Temp (%.1fC)", Temp.Temperature);
    }

    // 4. Bao ve Qua dong 2 chieu (OCP): Ngat neu |I| > 1.5A
    if (!bms_fault && fabsf(Battery.Current) > 1.5f)
    {
        bms_fault = 1;
        s_ocp_latched = 1;
        snprintf(s_ocp_reason, sizeof(s_ocp_reason), "OCP Curr (%.2fA)", Battery.Current);
        snprintf(fault_reason, sizeof(fault_reason), "%s", s_ocp_reason);
        UI_UpdateEdgeAI(3, 99.5f); // Kich hoat canh bao do ngay lap tuc
    }

    // 5. Bao ve thong minh bang SENTINEL EDGE AI:
    // Ngat ngay neu AI phat hien bat thuong (1=OVER-V, 2=UNDER-V, 3=OVER-I, 4=OVER-T)
    int ai_cls = UI_GetCurrentAIClass();
    if (!bms_fault && (ai_cls >= 1 && ai_cls <= 4))
    {
        bms_fault = 1;
        const char *ai_names[] = {"NORMAL", "AI: OVER-V", "AI: UNDER-V", "AI: OVER-I", "AI: OVER-T"};
        snprintf(fault_reason, sizeof(fault_reason), "%s", ai_names[ai_cls]);
    }

    // --- RA LENH CHO MOSFET PB0 (QUAT TAI) ---
    if (s_demo_mosfet_override == 1)
    {
        // Che do Demo Web ep bat: BAT MOSFET PB0 (QUAT QUAY)
        HAL_GPIO_WritePin(GPIOB, GPIO_PIN_0, GPIO_PIN_SET);
    }
    else if (s_demo_mosfet_override == 0)
    {
        // Che do Demo Web ep ngat: NGAT MOSFET PB0 (QUAT DUNG)
        HAL_GPIO_WritePin(GPIOB, GPIO_PIN_0, GPIO_PIN_RESET);
    }
    else
    {
        // Che do tu dong (Theo cam bien that va bao ve BMS):
        if (bms_fault)
        {
            // Phat hien su co -> NGAT MOSFET NGAY LAP TUC (VE 0V)
            HAL_GPIO_WritePin(GPIOB, GPIO_PIN_0, GPIO_PIN_RESET);
        }
        else
        {
            // Binh thuong an toan -> BAT MOSFET (CHO PHEP XA TAI)
            HAL_GPIO_WritePin(GPIOB, GPIO_PIN_0, GPIO_PIN_SET);
        }
    }
    // ==========================================================
    UI_UpdateDashboard(); // Cap nhat man hinh TFT ngay sau khi xet bao ve

		switch(Battery.Status)
{
    case BATTERY_IDLE:
        strcpy(statusStr,"IDLE");
        break;

    case BATTERY_CHARGING:
        strcpy(statusStr,"CHARGING");
        break;

    case BATTERY_DISCHARGING:
        strcpy(statusStr,"DISCHARGING");
        break;

    default:
        strcpy(statusStr,"UNKNOWN");
        break;
}

    uint8_t scl_val = HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_6);
    uint8_t sda_val = HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_7);

	sprintf(txBuff,
        "\r\n========== Battery ==========\r\n"
        "Pack Vol: %.2f V\r\n"
        "Battery INA219: init=%s | bus=%s | I=%s | SCL=%d SDA=%d | err=0x%02lX\r\n"
        "Node 1  : %.2f V | Cell 1: %.2f V\r\n"
        "Node 2  : %.2f V | Cell 2: %.2f V\r\n"
        "Node 3  : %.2f V | Cell 3: %.2f V\r\n"
        "Node 4  : %.2f V | Cell 4: %.2f V\r\n"
        "Current : %.3f A\r\n"
        "Power   : %.2f W\r\n"
        "Energy  : %.6f Wh\r\n"
        "Status  : %s\r\n"
        "SOC     : %d %%\r\n"
        "Temp    : %.1f C (PA0: %.3f V, ADC: %u)\r\n"
        "BMS MOS : %s [%s]\r\n"
        "=============================\r\n",

        Battery.Voltage,
        Battery.INA219Ready ? "OK" : "FAIL",
        Battery.BusReadOK ? "OK" : "FAIL",
        Battery.CurrentReadOK ? "OK" : "FAIL",
        scl_val, sda_val,
        hi2c1.ErrorCode,
        Battery.NodeVoltage[0], Battery.CellVoltage[0],
        Battery.NodeVoltage[1], Battery.CellVoltage[1],
        Battery.NodeVoltage[2], Battery.CellVoltage[2],
        Battery.NodeVoltage[3], Battery.CellVoltage[3],
				Battery.Current,
				Battery.Power,
				Battery.Energy,
				statusStr,
				Battery.SOC,
				Temp.Temperature,
				Temp.Voltage,
				adc_buffer[0],
				bms_fault ? "OFF (CUT)" : "ON (OK)",
				fault_reason);

		HAL_UART_Transmit(&huart1,
                  (uint8_t*)txBuff,
                  strlen(txBuff),
                  HAL_MAX_DELAY);
		{
			char sensorStatus[80];
			sprintf(sensorStatus, "Battery INA219: init=%s bus_read=%s current_read=%s\r\n",
				Battery.INA219Ready ? "OK" : "FAIL",
				Battery.BusReadOK ? "OK" : "FAIL",
				Battery.CurrentReadOK ? "OK" : "FAIL");
			HAL_UART_Transmit(&huart1, (uint8_t*)sensorStatus, strlen(sensorStatus), HAL_MAX_DELAY);
		}

		// Gửi JSON riêng biệt để đảm bảo không bị cắt xén
		sprintf(jsonBuff,
			"JSON: {\"V\":%.3f,\"I\":%.3f,\"P\":%.3f,\"E\":%.6f,\"T\":%.1f,\"SOC\":%d,\"SOH\":%d,"
			"\"OCP\":%d,\"MOS\":%d,"
			"\"CV\":[%.3f,%.3f,%.3f,%.3f],\"CSOC\":[%d,%d,%d,%d]}\r\n",
			Battery.Voltage,
			Battery.Current,
			Battery.Power,
			Battery.Energy,
			Temp.Temperature,
			Battery.SOC,
			Battery.SOH,
			s_ocp_latched ? 1 : 0,
			(HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_0) == GPIO_PIN_SET) ? 1 : 0,
			Battery.CellVoltage[0], Battery.CellVoltage[1], Battery.CellVoltage[2], Battery.CellVoltage[3],
			Battery.CellSOC[0], Battery.CellSOC[1], Battery.CellSOC[2], Battery.CellSOC[3]);
		HAL_UART_Transmit(&huart1,
			(uint8_t*)jsonBuff,
			strlen(jsonBuff),
			HAL_MAX_DELAY);
									
	BatteryConfig_Print(&huart1);

    // --- BẢO VỆ NGẮT UART KHỎI LỖI OVERRUN (ORE) ---
    // Nếu bạn gửi lệnh trong lúc STM32 đang bận truyền dữ liệu, 
    // phần cứng có thể báo lỗi Overrun và TỰ ĐỘNG TẮT ngắt nhận.
    // Đoạn code này sẽ ép STM32 bật lại ngắt nhận nếu phát hiện nó bị tắt.
    if(huart1.RxState == HAL_UART_STATE_READY)
    {
        __HAL_UART_CLEAR_OREFLAG(&huart1); // Xóa cờ lỗi
        HAL_UART_Receive_IT(&huart1, &rxData, 1); // Bật lại ngắt
    }
    // -----------------------------------------------

    // Giam sat qua dong nhanh moi 100ms trong luc cho chu ky 1s
    for (int tick = 0; tick < 10; tick++)
    {
        HAL_Delay(100);
        if (s_demo_mosfet_override == -1 && !s_ocp_latched && Battery.INA219Ready)
        {
            int16_t fast_ma = 0;
            if (INA219_ReadCurrent(&ina219, &fast_ma) == HAL_OK)
            {
                float fast_a = fast_ma / 1000.0f;
                if (fabsf(fast_a) > 1.5f)
                {
                    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_0, GPIO_PIN_RESET);
                    s_ocp_latched = 1;
                    Battery.Current = fast_a;
                    snprintf(s_ocp_reason, sizeof(s_ocp_reason), "OCP Curr (%.2fA)", fast_a);
                    UI_UpdateEdgeAI(3, 99.5f);
                    break;
                }
            }
        }
    }
  }
  /* USER CODE END 3 */
}

/**
  * @brief System Clock Configuration
  * @retval None
  */
void SystemClock_Config(void)
{
  RCC_OscInitTypeDef RCC_OscInitStruct = {0};
  RCC_ClkInitTypeDef RCC_ClkInitStruct = {0};
  RCC_PeriphCLKInitTypeDef PeriphClkInit = {0};

  /** Initializes the RCC Oscillators according to the specified parameters
  * in the RCC_OscInitTypeDef structure.
  */
  RCC_OscInitStruct.OscillatorType = RCC_OSCILLATORTYPE_HSE;
  RCC_OscInitStruct.HSEState = RCC_HSE_ON;
  RCC_OscInitStruct.HSEPredivValue = RCC_HSE_PREDIV_DIV1;
  RCC_OscInitStruct.HSIState = RCC_HSI_ON;
  RCC_OscInitStruct.PLL.PLLState = RCC_PLL_ON;
  RCC_OscInitStruct.PLL.PLLSource = RCC_PLLSOURCE_HSE;
  RCC_OscInitStruct.PLL.PLLMUL = RCC_PLL_MUL9;
  if (HAL_RCC_OscConfig(&RCC_OscInitStruct) != HAL_OK)
  {
    Error_Handler();
  }

  /** Initializes the CPU, AHB and APB buses clocks
  */
  RCC_ClkInitStruct.ClockType = RCC_CLOCKTYPE_HCLK|RCC_CLOCKTYPE_SYSCLK
                              |RCC_CLOCKTYPE_PCLK1|RCC_CLOCKTYPE_PCLK2;
  RCC_ClkInitStruct.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
  RCC_ClkInitStruct.AHBCLKDivider = RCC_SYSCLK_DIV1;
  RCC_ClkInitStruct.APB1CLKDivider = RCC_HCLK_DIV2;
  RCC_ClkInitStruct.APB2CLKDivider = RCC_HCLK_DIV1;

  if (HAL_RCC_ClockConfig(&RCC_ClkInitStruct, FLASH_LATENCY_2) != HAL_OK)
  {
    Error_Handler();
  }
  PeriphClkInit.PeriphClockSelection = RCC_PERIPHCLK_ADC;
  PeriphClkInit.AdcClockSelection = RCC_ADCPCLK2_DIV6;
  if (HAL_RCCEx_PeriphCLKConfig(&PeriphClkInit) != HAL_OK)
  {
    Error_Handler();
  }
}

/**
  * @brief ADC1 Initialization Function
  * @param None
  * @retval None
  */
static void MX_ADC1_Init(void)
{

  /* USER CODE BEGIN ADC1_Init 0 */

  /* USER CODE END ADC1_Init 0 */

  ADC_ChannelConfTypeDef sConfig = {0};

  /* USER CODE BEGIN ADC1_Init 1 */

  /* USER CODE END ADC1_Init 1 */

  /** Common config
  */
  hadc1.Instance = ADC1;
  hadc1.Init.ScanConvMode = ADC_SCAN_ENABLE;
  hadc1.Init.ContinuousConvMode = ENABLE;
  hadc1.Init.DiscontinuousConvMode = DISABLE;
  hadc1.Init.ExternalTrigConv = ADC_SOFTWARE_START;
  hadc1.Init.DataAlign = ADC_DATAALIGN_RIGHT;
  hadc1.Init.NbrOfConversion = 5;
  if (HAL_ADC_Init(&hadc1) != HAL_OK)
  {
    Error_Handler();
  }

  /** Configure Regular Channel
  */
  sConfig.Channel = ADC_CHANNEL_0;
  sConfig.Rank = ADC_REGULAR_RANK_1;
  sConfig.SamplingTime = ADC_SAMPLETIME_239CYCLES_5;
  if (HAL_ADC_ConfigChannel(&hadc1, &sConfig) != HAL_OK)
  {
    Error_Handler();
  }

  /** Configure Regular Channel
  */
  sConfig.Channel = ADC_CHANNEL_1;
  sConfig.Rank = ADC_REGULAR_RANK_2;
  if (HAL_ADC_ConfigChannel(&hadc1, &sConfig) != HAL_OK)
  {
    Error_Handler();
  }

  /** Configure Regular Channel
  */
  sConfig.Channel = ADC_CHANNEL_2;
  sConfig.Rank = ADC_REGULAR_RANK_3;
  if (HAL_ADC_ConfigChannel(&hadc1, &sConfig) != HAL_OK)
  {
    Error_Handler();
  }

  /** Configure Regular Channel
  */
  sConfig.Channel = ADC_CHANNEL_3;
  sConfig.Rank = ADC_REGULAR_RANK_4;
  if (HAL_ADC_ConfigChannel(&hadc1, &sConfig) != HAL_OK)
  {
    Error_Handler();
  }

  /** Configure Regular Channel
  */
  sConfig.Channel = ADC_CHANNEL_4;
  sConfig.Rank = ADC_REGULAR_RANK_5;
  if (HAL_ADC_ConfigChannel(&hadc1, &sConfig) != HAL_OK)
  {
    Error_Handler();
  }
  /* USER CODE BEGIN ADC1_Init 2 */

  /* USER CODE END ADC1_Init 2 */

}

/**
  * @brief ADC2 Initialization Function
  * @param None
  * @retval None
  */
static void MX_ADC2_Init(void)
{

  /* USER CODE BEGIN ADC2_Init 0 */

  /* USER CODE END ADC2_Init 0 */

  ADC_ChannelConfTypeDef sConfig = {0};

  /* USER CODE BEGIN ADC2_Init 1 */

  /* USER CODE END ADC2_Init 1 */

  /** Common config
  */
  hadc2.Instance = ADC2;
  hadc2.Init.ScanConvMode = ADC_SCAN_DISABLE;
  hadc2.Init.ContinuousConvMode = DISABLE;
  hadc2.Init.DiscontinuousConvMode = DISABLE;
  hadc2.Init.ExternalTrigConv = ADC_SOFTWARE_START;
  hadc2.Init.DataAlign = ADC_DATAALIGN_RIGHT;
  hadc2.Init.NbrOfConversion = 1;
  if (HAL_ADC_Init(&hadc2) != HAL_OK)
  {
    Error_Handler();
  }

  /** Configure Regular Channel
  */
  sConfig.Channel = ADC_CHANNEL_4;
  sConfig.Rank = ADC_REGULAR_RANK_1;
  sConfig.SamplingTime = ADC_SAMPLETIME_1CYCLE_5;
  if (HAL_ADC_ConfigChannel(&hadc2, &sConfig) != HAL_OK)
  {
    Error_Handler();
  }
  /* USER CODE BEGIN ADC2_Init 2 */

  /* USER CODE END ADC2_Init 2 */

}

/**
  * @brief I2C1 Initialization Function
  * @param None
  * @retval None
  */
static void MX_I2C1_Init(void)
{

  /* USER CODE BEGIN I2C1_Init 0 */

  /* USER CODE END I2C1_Init 0 */

  /* USER CODE BEGIN I2C1_Init 1 */

  /* USER CODE END I2C1_Init 1 */
  hi2c1.Instance = I2C1;
  hi2c1.Init.ClockSpeed = 100000;
  hi2c1.Init.DutyCycle = I2C_DUTYCYCLE_2;
  hi2c1.Init.OwnAddress1 = 0;
  hi2c1.Init.AddressingMode = I2C_ADDRESSINGMODE_7BIT;
  hi2c1.Init.DualAddressMode = I2C_DUALADDRESS_DISABLE;
  hi2c1.Init.OwnAddress2 = 0;
  hi2c1.Init.GeneralCallMode = I2C_GENERALCALL_DISABLE;
  hi2c1.Init.NoStretchMode = I2C_NOSTRETCH_DISABLE;
  if (HAL_I2C_Init(&hi2c1) != HAL_OK)
  {
    Error_Handler();
  }
  /* USER CODE BEGIN I2C1_Init 2 */

  /* USER CODE END I2C1_Init 2 */

}

/**
  * @brief SPI1 Initialization Function
  * @param None
  * @retval None
  */
static void MX_SPI1_Init(void)
{

  /* USER CODE BEGIN SPI1_Init 0 */

  /* USER CODE END SPI1_Init 0 */

  /* USER CODE BEGIN SPI1_Init 1 */

  /* USER CODE END SPI1_Init 1 */
  /* SPI1 parameter configuration*/
  hspi1.Instance = SPI1;
  hspi1.Init.Mode = SPI_MODE_MASTER;
  hspi1.Init.Direction = SPI_DIRECTION_2LINES;
  hspi1.Init.DataSize = SPI_DATASIZE_8BIT;
  hspi1.Init.CLKPolarity = SPI_POLARITY_LOW;
  hspi1.Init.CLKPhase = SPI_PHASE_1EDGE;
  hspi1.Init.NSS = SPI_NSS_SOFT;
  hspi1.Init.BaudRatePrescaler = SPI_BAUDRATEPRESCALER_4;
  hspi1.Init.FirstBit = SPI_FIRSTBIT_MSB;
  hspi1.Init.TIMode = SPI_TIMODE_DISABLE;
  hspi1.Init.CRCCalculation = SPI_CRCCALCULATION_DISABLE;
  hspi1.Init.CRCPolynomial = 10;
  if (HAL_SPI_Init(&hspi1) != HAL_OK)
  {
    Error_Handler();
  }
  /* USER CODE BEGIN SPI1_Init 2 */

  /* USER CODE END SPI1_Init 2 */

}

/**
  * @brief TIM2 Initialization Function
  * @param None
  * @retval None
  */
static void MX_TIM2_Init(void)
{

  /* USER CODE BEGIN TIM2_Init 0 */

  /* USER CODE END TIM2_Init 0 */

  TIM_ClockConfigTypeDef sClockSourceConfig = {0};
  TIM_MasterConfigTypeDef sMasterConfig = {0};

  /* USER CODE BEGIN TIM2_Init 1 */

  /* USER CODE END TIM2_Init 1 */
  htim2.Instance = TIM2;
  htim2.Init.Prescaler = 7199;
  htim2.Init.CounterMode = TIM_COUNTERMODE_UP;
  htim2.Init.Period = 999;
  htim2.Init.ClockDivision = TIM_CLOCKDIVISION_DIV1;
  htim2.Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_ENABLE;
  if (HAL_TIM_Base_Init(&htim2) != HAL_OK)
  {
    Error_Handler();
  }
  sClockSourceConfig.ClockSource = TIM_CLOCKSOURCE_INTERNAL;
  if (HAL_TIM_ConfigClockSource(&htim2, &sClockSourceConfig) != HAL_OK)
  {
    Error_Handler();
  }
  sMasterConfig.MasterOutputTrigger = TIM_TRGO_RESET;
  sMasterConfig.MasterSlaveMode = TIM_MASTERSLAVEMODE_DISABLE;
  if (HAL_TIMEx_MasterConfigSynchronization(&htim2, &sMasterConfig) != HAL_OK)
  {
    Error_Handler();
  }
  /* USER CODE BEGIN TIM2_Init 2 */

  /* USER CODE END TIM2_Init 2 */

}

/**
  * @brief USART1 Initialization Function
  * @param None
  * @retval None
  */
static void MX_USART1_UART_Init(void)
{

  /* USER CODE BEGIN USART1_Init 0 */

  /* USER CODE END USART1_Init 0 */

  /* USER CODE BEGIN USART1_Init 1 */

  /* USER CODE END USART1_Init 1 */
  huart1.Instance = USART1;
  huart1.Init.BaudRate = 115200;
  huart1.Init.WordLength = UART_WORDLENGTH_8B;
  huart1.Init.StopBits = UART_STOPBITS_1;
  huart1.Init.Parity = UART_PARITY_NONE;
  huart1.Init.Mode = UART_MODE_TX_RX;
  huart1.Init.HwFlowCtl = UART_HWCONTROL_NONE;
  huart1.Init.OverSampling = UART_OVERSAMPLING_16;
  if (HAL_UART_Init(&huart1) != HAL_OK)
  {
    Error_Handler();
  }
  /* USER CODE BEGIN USART1_Init 2 */

  /* USER CODE END USART1_Init 2 */

}

/**
  * Enable DMA controller clock
  */
static void MX_DMA_Init(void)
{

  /* DMA controller clock enable */
  __HAL_RCC_DMA1_CLK_ENABLE();

  /* DMA interrupt init */
  /* DMA1_Channel1_IRQn interrupt configuration */
  HAL_NVIC_SetPriority(DMA1_Channel1_IRQn, 0, 0);
  HAL_NVIC_EnableIRQ(DMA1_Channel1_IRQn);

}

/**
  * @brief GPIO Initialization Function
  * @param None
  * @retval None
  */
static void MX_GPIO_Init(void)
{
  GPIO_InitTypeDef GPIO_InitStruct = {0};
  /* USER CODE BEGIN MX_GPIO_Init_1 */

  /* USER CODE END MX_GPIO_Init_1 */

  /* GPIO Ports Clock Enable */
  __HAL_RCC_GPIOC_CLK_ENABLE();
  __HAL_RCC_GPIOD_CLK_ENABLE();
  __HAL_RCC_GPIOA_CLK_ENABLE();
  __HAL_RCC_GPIOB_CLK_ENABLE();

  /*Configure GPIO pin Output Level */
  HAL_GPIO_WritePin(LED_GPIO_Port, LED_Pin, GPIO_PIN_RESET);

  /*Configure GPIO pin Output Level */
  HAL_GPIO_WritePin(GPIOB, TFT_DC_Pin|TFT_RST_Pin|TFT_CS_Pin, GPIO_PIN_SET);
  HAL_GPIO_WritePin(GPIOB, TFT_BLK_Pin, GPIO_PIN_RESET);

  /*Configure GPIO pin : LED_Pin */
  GPIO_InitStruct.Pin = LED_Pin;
  GPIO_InitStruct.Mode = GPIO_MODE_OUTPUT_PP;
  GPIO_InitStruct.Pull = GPIO_NOPULL;
  GPIO_InitStruct.Speed = GPIO_SPEED_FREQ_LOW;
  HAL_GPIO_Init(LED_GPIO_Port, &GPIO_InitStruct);

  /*Configure GPIO pins : TFT_DC_Pin TFT_RST_Pin TFT_CS_Pin
                           TFT_BLK_Pin */
  GPIO_InitStruct.Pin = TFT_DC_Pin|TFT_RST_Pin|TFT_CS_Pin|TFT_BLK_Pin;
  GPIO_InitStruct.Mode = GPIO_MODE_OUTPUT_PP;
  GPIO_InitStruct.Pull = GPIO_NOPULL;
  GPIO_InitStruct.Speed = GPIO_SPEED_FREQ_HIGH;
  HAL_GPIO_Init(GPIOB, &GPIO_InitStruct);

  /* USER CODE BEGIN MX_GPIO_Init_2 */
  // Cau hinh PB0 dieu khien MOSFET mach bao ve BMS
  GPIO_InitStruct.Pin = GPIO_PIN_0;
  GPIO_InitStruct.Mode = GPIO_MODE_OUTPUT_PP;
  GPIO_InitStruct.Pull = GPIO_NOPULL;
  GPIO_InitStruct.Speed = GPIO_SPEED_FREQ_LOW;
  HAL_GPIO_Init(GPIOB, &GPIO_InitStruct);

  // Mac dinh ban dau ngat tai de an toan
  HAL_GPIO_WritePin(GPIOB, GPIO_PIN_0, GPIO_PIN_RESET);
  /* USER CODE END MX_GPIO_Init_2 */
}

/* USER CODE BEGIN 4 */
uint8_t current_page = 0;
// Hàm ngắt nhận dữ liệu UART (Được gọi tự động mỗi khi nhận 1 byte)
void HAL_UART_RxCpltCallback(UART_HandleTypeDef *huart)
{
    if(huart->Instance == USART1)
    {
        // Nhận dữ liệu cho đến khi gặp ký tự kết thúc \n hoặc \r
        if(rxData != '\n' && rxData != '\r') 
        {
            if(rxIndex < sizeof(rxBuffer) - 1)
            {
                rxBuffer[rxIndex++] = rxData;
            }
        }
        else
        {
            if (rxIndex > 0)
            {
                rxBuffer[rxIndex] = '\0'; // Kết thúc chuỗi để xử lý

                // Kiểm tra lệnh cấu hình chọn pin từ Database (Ví dụ: SET_PIN:3)
                // 1. Kiem tra ket qua Edge AI tu ESP32 gui ve (Vi du: AI_RES:5,81.5)
                if(strncmp(rxBuffer, "AI_RES:", 7) == 0)
                {
                    int ai_cls = 0;
                    float ai_sc = 0.0f;
                    if(sscanf(&rxBuffer[7], "%d,%f", &ai_cls, &ai_sc) >= 1)
                    {
                        if (!s_ocp_latched)
                        {
                            UI_UpdateEdgeAI(ai_cls, ai_sc);
                        }
                    }
                }
                // 2. Kiem tra lenh dieu khien MOSFET tu Che do Demo Web (MOSFET:1, MOSFET:0, MOSFET:AUTO)
                else if(strncmp(rxBuffer, "MOSFET:", 7) == 0)
                {
                    if(strncmp(&rxBuffer[7], "1", 1) == 0)
                    {
                        s_demo_mosfet_override = 1;  // Ep bat quat (MOSFET PB0 = 1)
                        s_ocp_latched = 0;           // Reset chot OCP
                        s_ocp_reason[0] = '\0';
                    }
                    else if(strncmp(&rxBuffer[7], "0", 1) == 0)
                    {
                        s_demo_mosfet_override = 0;  // Ep tat quat (MOSFET PB0 = 0)
                    }
                    else
                    {
                        s_demo_mosfet_override = -1; // Quay ve tu dong theo cam bien that
                        s_ocp_latched = 0;           // Reset chot OCP
                        s_ocp_reason[0] = '\0';
                    }
                }
                else if(strncmp(rxBuffer, "RESET_SOH", 9) == 0)
                {
                    SOH_RequestReset();
                }
                else if(strncmp(rxBuffer, "RESET", 5) == 0 || strncmp(rxBuffer, "UNLATCH", 7) == 0)
                {
                    s_ocp_latched = 0;
                    s_ocp_reason[0] = '\0';
                    s_demo_mosfet_override = -1;
                    UI_UpdateEdgeAI(0, 99.0f);
                }
                // 3. Kiem tra lenh cau hinh chon pin tu Database (Vi du: SET_PIN:3)
                else if(strncmp(rxBuffer, "SET_PIN:", 8) == 0)
                {
                    int id = 0;
                    sscanf(&rxBuffer[8], "%d", &id); 
                    
                    if(id >= 0 && id <= 6) // Hỗ trợ từ ID 0 đến 6
                    {
                        BatteryConfig_Select(id);
                    }
                }
                rxIndex = 0;
            }
        }
        HAL_UART_Receive_IT(&huart1, &rxData, 1);
    }
}

// Tu dong phuc hoi ngat nhan UART khi gap loi Overrun (ORE) hoac Noise (NE)
void HAL_UART_ErrorCallback(UART_HandleTypeDef *huart)
{
    if(huart->Instance == USART1)
    {
        __HAL_UART_CLEAR_OREFLAG(huart);
        __HAL_UART_CLEAR_NEFLAG(huart);
        __HAL_UART_CLEAR_FEFLAG(huart);
        HAL_UART_Receive_IT(huart, &rxData, 1);
    }
}
/* USER CODE END 4 */

/**
  * @brief  This function is executed in case of error occurrence.
  * @retval None
  */
void Error_Handler(void)
{
  /* USER CODE BEGIN Error_Handler_Debug */
  /* User can add his own implementation to report the HAL error return state */
  __disable_irq();
  while (1)
  {
  }
  /* USER CODE END Error_Handler_Debug */
}
#ifdef USE_FULL_ASSERT
/**
  * @brief  Reports the name of the source file and the source line number
  *         where the assert_param error has occurred.
  * @param  file: pointer to the source file name
  * @param  line: assert_param error line source number
  * @retval None
  */
void assert_failed(uint8_t *file, uint32_t line)
{
  /* USER CODE BEGIN 6 */
  /* User can add his own implementation to report the file name and line number,
     ex: printf("Wrong parameters value: file %s on line %d\r\n", file, line) */
  /* USER CODE END 6 */
}
#endif /* USE_FULL_ASSERT */
