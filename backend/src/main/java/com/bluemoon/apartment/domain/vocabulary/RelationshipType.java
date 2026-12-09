package com.bluemoon.apartment.domain.vocabulary;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum RelationshipType {
    OWNER("Chủ hộ"),
    SPOUSE("Vợ/Chồng"),
    CHILD("Con"),
    PARENT("Cha/Mẹ"),
    SIBLING("Anh/Chị/Em"),
    GRANDPARENT("Ông/Bà"),
    GRANDCHILD("Cháu"),
    RELATIVE("Họ hàng"),
    OTHER("Khác");

    private final String label;
}
