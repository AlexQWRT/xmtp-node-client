DOCKER-COMPOSE=docker compose


install: install-env \
	install-docker-override \
	install-node-packages \
	run

install-env:
	cp --update=none ./docker/.env.example ./docker/.env
	cp --update=none ./src/.env.example ./src/.env

install-docker-override:
	cp --update=none ./docker/compose.override.yml.example ./docker/compose.override.yml

install-docker-node:
	cd docker && \
    $(DOCKER-COMPOSE) build --build-arg HOST_UID=$(shell id -u) node && \
    $(DOCKER-COMPOSE) up -d node

install-node-packages:
	cd docker && $(DOCKER-COMPOSE) run --rm -T node yarn install

clean:
	cd docker && $(DOCKER-COMPOSE) down
	git clean -ffdx -e .idea

run:
	cd docker && $(DOCKER-COMPOSE) run --rm -it node bash

run-root:
	cd docker && $(DOCKER-COMPOSE) run --rm -it -u root node bash
