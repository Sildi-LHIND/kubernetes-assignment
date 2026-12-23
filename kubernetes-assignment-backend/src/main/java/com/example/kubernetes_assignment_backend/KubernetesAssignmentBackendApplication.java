package com.example.kubernetes_assignment_backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class KubernetesAssignmentBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(KubernetesAssignmentBackendApplication.class, args);
	}

}
