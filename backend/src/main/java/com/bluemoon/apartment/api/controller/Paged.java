package com.bluemoon.apartment.api.controller;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

/** Builds the page/size/sortBy/direction style paging used by the utility & vehicle endpoints. */
final class Paged {
    private Paged() {
    }

    static PageRequest pageRequest(int page, int size, String sortBy, String direction) {
        return PageRequest.of(page, size, Sort.by(Sort.Direction.fromString(direction.toUpperCase()), sortBy));
    }
}
