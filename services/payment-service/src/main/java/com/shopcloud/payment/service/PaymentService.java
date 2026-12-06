package com.shopcloud.payment.service;

import com.shopcloud.payment.dto.PaymentRequest;
import com.shopcloud.payment.dto.PaymentResponse;
import com.shopcloud.payment.dto.RefundRequest;

import java.util.List;

public interface PaymentService {

    PaymentResponse processPayment(PaymentRequest request);

    PaymentResponse getPaymentByTransactionId(String transactionId);

    List<PaymentResponse> getPaymentsByOrderId(Long orderId);

    PaymentResponse refundPayment(RefundRequest request);
}
