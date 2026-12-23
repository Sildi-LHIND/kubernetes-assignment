package com.example.kubernetes_assignment_backend;

import com.example.kubernetes_assignment_backend.model.Order;
import com.example.kubernetes_assignment_backend.model.OrderStatus;
import com.example.kubernetes_assignment_backend.repository.OrderRepository;
import com.example.kubernetes_assignment_backend.service.OrderProcessingService;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.bson.Document;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

@ExtendWith(MockitoExtension.class)
class OrderProcessingServiceTests {

	@Mock
	private OrderRepository orderRepository;

	@Mock
	private MongoTemplate mongoTemplate;

	private OrderProcessingService orderProcessingService;

	@BeforeEach
	void setUp() {
		orderProcessingService = new OrderProcessingService(orderRepository, mongoTemplate, 0);
	}

	@Test
	void confirmsOrdersOfTenItemsOrFewer() {
		Order order = order("ORD-1", "Notebook", 10, OrderStatus.PENDING);
		when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));

		orderProcessingService.process(order.getId());

		ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
		ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
		verify(mongoTemplate).updateFirst(query.capture(), update.capture(), eq(Order.class));
		Document set = update.getValue().getUpdateObject().get("$set", Document.class);
		assertEquals(OrderStatus.CONFIRMED, set.get("status"));
		assertEquals(OrderStatus.PENDING, query.getValue().getQueryObject().get("status"));
	}

	@Test
	void rejectsOrdersOverTenItems() {
		Order order = order("ORD-2", "Notebook", 11, OrderStatus.PENDING);
		when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));

		orderProcessingService.process(order.getId());

		ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
		verify(mongoTemplate).updateFirst(any(Query.class), update.capture(), eq(Order.class));
		assertEquals(
				OrderStatus.REJECTED,
				update.getValue().getUpdateObject().get("$set", Document.class).get("status"));
	}

	@Test
	void duplicateCompletedMessageDoesNotChangeOrderAgain() {
		Order order = order("ORD-3", "Notebook", 1, OrderStatus.CONFIRMED);
		when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));

		orderProcessingService.process(order.getId());

		verifyNoInteractions(mongoTemplate);
	}

	@Test
	void brokenProductFailsForRetryAndParking() {
		Order order = order("ORD-4", "broken", 1, OrderStatus.PENDING);
		when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));

		assertThrows(IllegalStateException.class, () -> orderProcessingService.process(order.getId()));

		verifyNoInteractions(mongoTemplate);
	}

	@Test
	void alreadyParkedOrderIsRejectedWithoutReprocessing() {
		Order order = order("ORD-5", "broken", 1, OrderStatus.PARKED);
		when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));

		assertThrows(
				AmqpRejectAndDontRequeueException.class,
				() -> orderProcessingService.process(order.getId()));

		verifyNoInteractions(mongoTemplate);
	}

	private Order order(String id, String product, int quantity, OrderStatus status) {
		Order order = new Order();
		order.setId(id);
		order.setProduct(product);
		order.setQuantity(quantity);
		order.setStatus(status);
		return order;
	}
}
