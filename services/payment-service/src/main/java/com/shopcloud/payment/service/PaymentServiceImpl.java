package com.shopcloud.payment.service;

import com.shopcloud.payment.dto.PaymentRequest;
import com.shopcloud.payment.dto.PaymentResponse;
import com.shopcloud.payment.dto.RefundRequest;
import com.shopcloud.payment.exception.PaymentException;
import com.shopcloud.payment.model.PaymentStatus;
import com.shopcloud.payment.model.PaymentTransaction;
import com.shopcloud.payment.repository.PaymentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class PaymentServiceImpl implements PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentServiceImpl.class);
    private final PaymentRepository paymentRepository;

    public PaymentServiceImpl(PaymentRepository paymentRepository) {
        this.paymentRepository = paymentRepository;
    }

    @Override
    @Transactional
    public PaymentResponse processPayment(PaymentRequest request) {
        log.info("Processing payment for orderId: {}, userId: {}, amount: {} {}",
                request.getOrderId(), request.getUserId(), request.getAmount(), request.getCurrency());

        // 1. Check idempotency if key provided
        if (request.getIdempotencyKey() != null && !request.getIdempotencyKey().isBlank()) {
            Optional<PaymentTransaction> existing = paymentRepository.findByIdempotencyKey(request.getIdempotencyKey());
            if (existing.isPresent()) {
                log.info("Idempotent request matched existing transaction: {}", existing.get().getTransactionId());
                return mapToResponse(existing.get());
            }
        }

        // 2. Validate payment rules (e.g. maximum transaction limit)
        if (request.getAmount().compareTo(new BigDecimal("100000.00")) > 0) {
            log.warn("Payment rejected: Amount {} exceeds maximum transaction threshold", request.getAmount());
            throw new PaymentException("Payment exceeds transaction threshold limit of $100,000");
        }

        // 3. Simulate payment authorization
        String transactionId = "TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String authCode = "AUTH-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        PaymentTransaction transaction = new PaymentTransaction(
                transactionId,
                request.getOrderId(),
                request.getUserId(),
                request.getAmount(),
                request.getCurrency().toUpperCase(),
                PaymentStatus.SETTLED,
                request.getPaymentMethod(),
                request.getIdempotencyKey(),
                authCode
        );

        PaymentTransaction saved = paymentRepository.save(transaction);
        log.info("Payment settled successfully. Transaction ID: {}, Auth Code: {}", transactionId, authCode);

        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PaymentResponse getPaymentByTransactionId(String transactionId) {
        PaymentTransaction transaction = paymentRepository.findByTransactionId(transactionId)
                .orElseThrow(() -> new PaymentException("Transaction not found for ID: " + transactionId));
        return mapToResponse(transaction);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentResponse> getPaymentsByOrderId(Long orderId) {
        return paymentRepository.findByOrderId(orderId)
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public PaymentResponse refundPayment(RefundRequest request) {
        log.info("Processing refund for transactionId: {}, refundAmount: {}", request.getTransactionId(), request.getAmount());

        PaymentTransaction transaction = paymentRepository.findByTransactionId(request.getTransactionId())
                .orElseThrow(() -> new PaymentException("Transaction not found for ID: " + request.getTransactionId()));

        if (transaction.getStatus() != PaymentStatus.SETTLED && transaction.getStatus() != PaymentStatus.AUTHORIZED) {
            throw new PaymentException("Cannot refund transaction with status: " + transaction.getStatus());
        }

        if (request.getAmount().compareTo(transaction.getAmount()) > 0) {
            throw new PaymentException("Refund amount cannot exceed original transaction amount");
        }

        transaction.setStatus(PaymentStatus.REFUNDED);
        transaction.setFailureReason("Refunded: " + (request.getReason() != null ? request.getReason() : "Customer request"));

        PaymentTransaction updated = paymentRepository.save(transaction);
        log.info("Refund processed successfully for transaction ID: {}", request.getTransactionId());

        return mapToResponse(updated);
    }

    private PaymentResponse mapToResponse(PaymentTransaction tx) {
        return new PaymentResponse(
                tx.getTransactionId(),
                tx.getOrderId(),
                tx.getUserId(),
                tx.getAmount(),
                tx.getCurrency(),
                tx.getStatus(),
                tx.getAuthorizationCode(),
                tx.getFailureReason(),
                tx.getCreatedAt() != null ? tx.getCreatedAt() : Instant.now()
        );
    }
}
