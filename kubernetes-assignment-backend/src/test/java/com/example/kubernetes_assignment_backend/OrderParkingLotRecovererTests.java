package com.example.kubernetes_assignment_backend;

import com.example.kubernetes_assignment_backend.messaging.OrderParkingLotRecoverer;
import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.model.OrderStatus;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

@ExtendWith(MockitoExtension.class)
class OrderParkingLotRecovererTests {

	@Mock
	private MongoTemplate mongoTemplate;

	@Test
	void marksFailedOrderParkedAndRejectsItToTheParkingQueue() {
		OrderParkingLotRecoverer recoverer = new OrderParkingLotRecoverer(mongoTemplate);
		Message message = new Message(
				"ORD-9".getBytes(StandardCharsets.UTF_8),
				new MessageProperties());

		assertThrows(AmqpRejectAndDontRequeueException.class, () -> recoverer.recover(message, new RuntimeException()));

		ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
		verify(mongoTemplate).updateFirst(any(Query.class), update.capture(), eq(Order.class));
		org.bson.Document set = update.getValue().getUpdateObject().get("$set", org.bson.Document.class);
		org.junit.jupiter.api.Assertions.assertEquals(OrderStatus.PARKED, set.get("status"));
	}
}
