package com.bluemoon.apartment.application.mail;

/** Outbound mail port; implementations must not throw for delivery failures. */
public interface MailGateway {
    void send(String to, String subject, String text, boolean html);
}
