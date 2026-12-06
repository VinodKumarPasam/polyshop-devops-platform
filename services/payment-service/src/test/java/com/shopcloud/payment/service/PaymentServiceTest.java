package com.shopcloud.payment.service;

import com.shopcloud.payment.dto.PaymentRequest;
import com.shopcloud.payment.dto.PaymentResponse;
import com.shopcloud.payment.dto.RefundRequest;
import com.shopcloud.payment.exception.PaymentException;
import com.shopcloud.payment.model.PaymentStatus;
import com.shopcloud.payment.model.PaymentTransaction;
import com.shopcloud.payment.repository.PaymentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private PaymentRepository paymentRepository;

    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        paymentService = new PaymentServiceImpl(paymentRepository);
    }

    @Test
    @DisplayName("Should successfully process valid payment and return settled transaction")
    void testProcessPayment_Success() {
        PaymentRequest request = new PaymentRequest(
                101L, 1L, new BigDecimal("149.99"), "USD", "CREDIT_CARD", "idemp-001"
        );

        when(paymentRepository.findByIdempotencyKey("idemp-001")).thenReturn(Optional.empty());
        when(paymentRepository.save(any(PaymentTransaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        PaymentResponse response = paymentService.processPayment(request);

        assertNotNull(response);
        assertEquals(PaymentStatus.SETTLED, response.getStatus());
        assertEquals(new BigDecimal("149.99"), response.getAmount());
        assertEquals("USD", response.getCurrency());
        assertNotNull(response.getTransactionId());
        assertNotNull(response.getAuthorizationCode());
        verify(paymentRepository, times(1)).save(any(PaymentTransaction.class));
    }

    @Test
    @DisplayName("Should return existing transaction when idempotency key is repeated")
    void testProcessPayment_IdempotentDuplicate() {
        PaymentTransaction existing = new PaymentTransaction(
                "TXN-EXISTING", 101L, 1L, new BigDecimal("149.99"), "USD",
                PaymentStatus.SETTLED, "CREDIT_CARD", "idemp-repeat", "AUTH-999"
        );

        when(paymentRepository.findByIdempotencyKey("idemp-repeat")).thenReturn(Optional.of(existing));

        PaymentRequest request = new PaymentRequest(
                101L, 1L, new BigDecimal("149.99"), "USD", "CREDIT_CARD", "idemp-repeat"
        );

        PaymentResponse response = paymentService.processPayment(request);

        assertEquals("TXN-EXISTING", response.getTransactionId());
        assertEquals("AUTH-999", response.getAuthorizationCode());
        verify(paymentRepository, never()).save(any(PaymentTransaction.class));
    }

    @Test
    @DisplayName("Should reject payment exceeding threshold limit of $100,000")
    void testProcessPayment_ThresholdExceeded() {
        PaymentRequest request = new PaymentRequest(
                102L, 1L, new BigDecimal("250000.00"), "USD", "CREDIT_CARD", "idemp-overlimit"
        );

        PaymentException exception = assertThrows(PaymentException.class, () -> {
            paymentService.processPayment(request);
        });

        assertTrue(exception.getMessage().contains("threshold limit"));
        verify(paymentRepository, never()).save(any(PaymentTransaction.class));
    }

    @Test
    @DisplayName("Should successfully refund a settled transaction")
    void testRefundPayment_Success() {
        PaymentTransaction settled = new PaymentTransaction(
                "TXN-REFUND-ME", 103L, 2L, new BigDecimal("89.50"), "USD",
                PaymentStatus.SETTLED, "CREDIT_CARD", null, "AUTH-123"
        );

        when(paymentRepository.findByTransactionId("TXN-REFUND-ME")).thenReturn(Optional.of(settled));
        when(paymentRepository.save(any(PaymentTransaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RefundRequest refundReq = new RefundRequest("TXN-REFUND-ME", new BigDecimal("89.50"), "Customer requested return");
        PaymentResponse response = paymentService.refundPayment(refundReq);

        assertNotNull(response);
        assertEquals(PaymentStatus.REFUNDED, response.getStatus());
        verify(paymentRepository, times(1)).save(settled);
    }
}
