package com.example.kubernetes_assignment_backend.messaging;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.model.OrderStatus;

import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.retry.MessageRecoverer;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static com.example.kubernetes_assignment_backend.model.OrderStatus.PENDING;

@Component
public class OrderParkingLotRecoverer implements MessageRecoverer {

	private static final Logger log = LoggerFactory.getLogger(OrderParkingLotRecoverer.class);

	private final MongoTemplate mongoTemplate;

	public OrderParkingLotRecoverer(MongoTemplate mongoTemplate) {
		this.mongoTemplate = mongoTemplate;
	}

	@Override
	public void recover(Message message, Throwable cause) {
		String orderId = new String(message.getBody(), StandardCharsets.UTF_8);
		mongoTemplate.updateFirst(
				Query.query(Criteria.where("_id").is(orderId).and("status").is(PENDING)),
				new Update()
						.set("status", OrderStatus.PARKED)
						.set("failureReason", "Processing failed after retries.")
						.set("completedAt", Instant.now()),
				Order.class);
		log.error("Order {} exhausted its processing retries and is being sent to the parking queue.", orderId, cause);
		throw new AmqpRejectAndDontRequeueException("Order processing exhausted its retries.", cause);
	}
}
