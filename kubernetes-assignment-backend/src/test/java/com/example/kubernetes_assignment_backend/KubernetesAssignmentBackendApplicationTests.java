package com.example.kubernetes_assignment_backend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {
		"spring.rabbitmq.listener.simple.auto-startup=false",
		"orders.publisher.enabled=false"
})
class KubernetesAssignmentBackendApplicationTests {

	@Test
	void contextLoads() {
	}

}
