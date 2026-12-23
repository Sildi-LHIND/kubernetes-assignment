package com.example.kubernetes_assignment_backend.messaging;

import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.repository.OrderRepository;

import org.springframework.amqp.AmqpException;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import static com.example.kubernetes_assignment_backend.config.OrderQueueConfiguration.ORDERS_EXCHANGE;
import static com.example.kubernetes_assignment_backend.config.OrderQueueConfiguration.ORDERS_ROUTING_KEY;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Component
@ConditionalOnProperty(name = "orders.publisher.enabled", havingValue = "true", matchIfMissing = true)
public class OrderMessagePublisher {

	private static final Logger log = LoggerFactory.getLogger(OrderMessagePublisher.class);

	private final OrderRepository orderRepository;
	private final RabbitTemplate rabbitTemplate;
	private final MongoTemplate mongoTemplate;
	private final Set<String> publishingOrderIds = ConcurrentHashMap.newKeySet();

	public OrderMessagePublisher(
			OrderRepository orderRepository,
			RabbitTemplate rabbitTemplate,
			MongoTemplate mongoTemplate) {
		this.orderRepository = orderRepository;
		this.rabbitTemplate = rabbitTemplate;
		this.mongoTemplate = mongoTemplate;
	}

	@Scheduled(fixedDelayString = "${orders.publisher.poll-interval-ms:1000}")
	public void publishUnsentOrders() {
		for (Order order : orderRepository.findTop100ByPublishedAtIsNullOrderByCreatedAtAsc()) {
			if (publishingOrderIds.add(order.getId())) {
				publish(order);
			}
		}
	}

	private void publish(Order order) {
		CorrelationData correlationData = new CorrelationData(order.getId());
		try {
			rabbitTemplate.convertAndSend(
					ORDERS_EXCHANGE,
					ORDERS_ROUTING_KEY,
					order.getId(),
					message -> {
						message.getMessageProperties().setDeliveryMode(MessageDeliveryMode.PERSISTENT);
						message.getMessageProperties().setContentType("text/plain");
						return message;
					},
					correlationData);
			correlationData.getFuture().whenComplete((confirm, failure) -> {
				try {
					if (failure != null) {
						log.error("Failed to publish order {} to RabbitMQ; it will be retried.", order.getId(), failure);
						return;
					}
					if (!confirm.isAck() || correlationData.getReturned() != null) {
						log.error("RabbitMQ did not route order {}; it will be retried: {}",
								order.getId(), confirm.getReason());
						return;
					}

					markPublished(order.getId());
				} finally {
					publishingOrderIds.remove(order.getId());
				}
			});
		} catch (AmqpException exception) {
			publishingOrderIds.remove(order.getId());
			log.error("Failed to publish order {} to RabbitMQ; it will be retried.", order.getId(), exception);
		}
	}

	private void markPublished(String orderId) {
		try {
			var result = mongoTemplate.updateFirst(
					Query.query(Criteria.where("_id").is(orderId).and("publishedAt").is(null)),
					new Update().set("publishedAt", Instant.now()),
					Order.class);
			if (result.getModifiedCount() == 0) {
				log.debug("Order {} was already marked as published.", orderId);
			}
		} catch (DataAccessException exception) {
			log.error("Could not record the RabbitMQ confirmation for order {}; it will be republished.", orderId, exception);
		}
	}
}
