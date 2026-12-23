package com.example.kubernetes_assignment_backend;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import static com.example.kubernetes_assignment_backend.OrderQueueConfiguration.ORDERS_QUEUE;

@Component
public class OrderMessageListener {

	private final OrderProcessingService orderProcessingService;

	public OrderMessageListener(OrderProcessingService orderProcessingService) {
		this.orderProcessingService = orderProcessingService;
	}

	@RabbitListener(queues = ORDERS_QUEUE)
	public void receive(String orderId) {
		orderProcessingService.process(orderId);
	}
}
