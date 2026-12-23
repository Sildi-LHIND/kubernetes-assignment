package com.example.kubernetes_assignment_backend;

import java.time.Instant;

import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import static com.example.kubernetes_assignment_backend.OrderStatus.CONFIRMED;
import static com.example.kubernetes_assignment_backend.OrderStatus.PENDING;
import static com.example.kubernetes_assignment_backend.OrderStatus.PARKED;
import static com.example.kubernetes_assignment_backend.OrderStatus.REJECTED;

@Service
public class OrderProcessingService {

	private final OrderRepository orderRepository;
	private final MongoTemplate mongoTemplate;
	private final long processingDelayMs;

	public OrderProcessingService(
			OrderRepository orderRepository,
			MongoTemplate mongoTemplate,
			@Value("${orders.processing.delay-ms:2000}") long processingDelayMs) {
		this.orderRepository = orderRepository;
		this.mongoTemplate = mongoTemplate;
		this.processingDelayMs = processingDelayMs;
	}

	public void process(String orderId) {
		Order order = orderRepository.findById(orderId)
				.orElseThrow(() -> new IllegalStateException("Order " + orderId + " does not exist."));

		if (order.getStatus() == PARKED) {
			throw new AmqpRejectAndDontRequeueException("Order is already parked.");
		}
		if (order.getStatus() != PENDING) {
			return;
		}
		if ("broken".equalsIgnoreCase(order.getProduct().trim())) {
			throw new IllegalStateException("The product 'broken' fails during processing.");
		}

		try {
			Thread.sleep(processingDelayMs);
		} catch (InterruptedException exception) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException("Order processing was interrupted.", exception);
		}

		OrderStatus finalStatus = order.getQuantity() > 10 ? REJECTED : CONFIRMED;
		mongoTemplate.updateFirst(
				Query.query(Criteria.where("_id").is(orderId).and("status").is(PENDING)),
				new Update()
						.set("status", finalStatus)
						.set("completedAt", Instant.now())
						.unset("failureReason"),
				Order.class);
	}
}
