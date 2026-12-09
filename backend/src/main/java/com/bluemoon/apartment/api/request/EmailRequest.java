package com.bluemoon.apartment.api.request;

public record EmailRequest(String to, String subject, String text, boolean isHtml) {
}
