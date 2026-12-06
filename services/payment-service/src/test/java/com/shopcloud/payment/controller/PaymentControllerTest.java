package com.shopcloud.payment.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shopcloud.payment.dto.PaymentRequest;
import com.shopcloud.payment.dto.PaymentResponse;
import com.shopcloud.payment.model.PaymentStatus;
import com.shopcloud.payment.service.PaymentService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PaymentControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private PaymentService paymentService;

    @Test
    @DisplayName("GET / should return service info and status 200")
    void testRootEndpoint() throws Exception {
        mockMvc.perform(get("/"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.service").value("payment-service"))
                .andExpect(jsonPath("$.status").value("running"));
    }

    @Test
    @DisplayName("GET /health/live should return status UP and HTTP 200")
    void testLivenessProbe() throws Exception {
        mockMvc.perform(get("/health/live"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.service").value("payment-service"));
    }

    @Test
    @DisplayName("POST /api/payments/process should return 201 Created for valid payload")
    void testProcessPayment_Success() throws Exception {
        PaymentRequest request = new PaymentRequest(
                1001L, 42L, new BigDecimal("99.99"), "USD", "CREDIT_CARD", "idemp-ctrl-1"
        );

        PaymentResponse mockResponse = new PaymentResponse(
                "TXN-CTRL-SUCCESS", 1001L, 42L, new BigDecimal("99.99"), "USD",
                PaymentStatus.SETTLED, "AUTH-CTRL-999", null, Instant.now()
        );

        when(paymentService.processPayment(any(PaymentRequest.class))).thenReturn(mockResponse);

        mockMvc.perform(post("/api/payments/process")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.transactionId").value("TXN-CTRL-SUCCESS"))
                .andExpect(jsonPath("$.status").value("SETTLED"))
                .andExpect(jsonPath("$.amount").value(99.99));
    }

    @Test
    @DisplayName("POST /api/payments/process should return 400 Bad Request when amount is missing")
    void testProcessPayment_ValidationError() throws Exception {
        PaymentRequest invalidRequest = new PaymentRequest();
        invalidRequest.setOrderId(1001L);
        invalidRequest.setUserId(42L);
        // amount is null -> violates @NotNull

        mockMvc.perform(post("/api/payments/process")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidRequest)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Validation Failed"));
    }
}
