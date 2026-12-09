package com.bluemoon.apartment.application.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class SmtpMailGateway implements MailGateway {
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    public SmtpMailGateway(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.mailSenderProvider = mailSenderProvider;
    }

    @Override
    public void send(String to, String subject, String text, boolean html) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            log.warn("No JavaMailSender configured (spring.mail.host is unset); skipping email to {}", to);
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(text, html);
            mailSender.send(message);
            log.info("Email sent successfully to {}", to);
        } catch (MessagingException ex) {
            // Delivery failure is logged, not propagated: callers stay decoupled from SMTP state.
            log.error("Failed to send email to {}", to, ex);
        }
    }
}
