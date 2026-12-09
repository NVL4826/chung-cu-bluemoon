package com.bluemoon.apartment.api.controller.graphql;

import com.bluemoon.apartment.api.response.HouseholdResponse;
import com.bluemoon.apartment.api.response.ResidentResponse;
import com.bluemoon.apartment.application.service.HouseholdService;
import com.bluemoon.apartment.application.service.ResidentService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.graphql.data.method.annotation.SchemaMapping;
import org.springframework.stereotype.Controller;

import java.util.List;

@Slf4j
@Controller
public class HouseholdGraphQLController {
    private final HouseholdService households;
    private final ResidentService residents;

    public HouseholdGraphQLController(HouseholdService households, ResidentService residents) {
        this.households = households;
        this.residents = residents;
    }

    @QueryMapping
    public List<HouseholdResponse> searchHouseholds(@Argument String keyword) {
        log.info("GraphQL: Searching households with keyword: {}", keyword);
        return households.search(keyword);
    }

    @QueryMapping
    public HouseholdResponse getHouseholdById(@Argument Integer id) {
        log.info("GraphQL: Fetching household with id: {}", id);
        return households.getById(id);
    }

    @QueryMapping
    public HouseholdResponse getHouseholdByCode(@Argument String code) {
        log.info("GraphQL: Fetching household with code: {}", code);
        return households.getByCode(code);
    }

    @SchemaMapping(typeName = "Household")
    public List<ResidentResponse> residents(HouseholdResponse household) {
        log.info("GraphQL: Fetching residents for household: {}", household.id());
        return residents.listByHousehold(household.id());
    }
}
