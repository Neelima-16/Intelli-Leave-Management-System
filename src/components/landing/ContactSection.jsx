import React, { useState } from 'react';
import { Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useSupportActions } from '../../hooks';
import { useToast } from '../../context/ToastContext';
import { AnimatedCheckmark } from '../common/AnimatedCheckmark';
import { SectionHeader } from '../common/SectionHeader';
import { Button } from '../common/Button';
import { DEMO_CONTACT_INFO } from '../../data/landingData';
import './ContactSection.css';

export function ContactSection() {
  const [submitPhase, setSubmitPhase] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const { pushToast } = useToast();
  const { submitInquiry } = useSupportActions();

  const handleDemoSubmit = async (e) => {
    e.preventDefault();
    if (submitPhase === 'sending') return;
    setErrorMsg('');
    setSubmitPhase('sending');

    try {
      const result = await submitInquiry({ name, department, email, message });
      if (!result.ok) {
        setSubmitPhase('idle');
        setErrorMsg(result.message || 'Unable to submit inquiry.');
        return;
      }

      setSubmitPhase('sent');
      pushToast({
        title: result.mode === 'api' ? 'Inquiry Submitted' : 'Demo Inquiry Previewed',
        message:
          result.mode === 'api'
            ? 'Your helpdesk inquiry was delivered to the institutional backend.'
            : 'Your sample helpdesk inquiry rendered cleanly without backend transmission.',
        tone: 'success',
      });
    } catch (err) {
      setSubmitPhase('idle');
      setErrorMsg(err?.message || 'Unable to reach helpdesk backend.');
    }
  };

  return (
    <section id="contact" className="section section--secondary" aria-labelledby="contact-heading">
      <div className="container">
        <SectionHeader
          headingId="contact-heading"
          eyebrow="Institutional helpdesk"
          title="Portal Support & Helpdesk"
          subtitle="Academic project preview — sample support channels and local inquiry simulation for MIC College of Technology."
        />

        <div className="contact-shell">
          <div className="contact-shell__info">
            <div>
              <h3 className="contact-shell__title">{DEMO_CONTACT_INFO.officeTitle}</h3>
              <p className="contact-shell__sub">{DEMO_CONTACT_INFO.institution}</p>
            </div>

            <div className="contact-directory">
              <div className="contact-directory__row">
                <span className="contact-directory__key">
                  <Mail size={15} aria-hidden="true" />
                  Support email
                </span>
                <span className="contact-directory__val">{DEMO_CONTACT_INFO.email}</span>
              </div>

              <div className="contact-directory__row">
                <span className="contact-directory__key">
                  <Phone size={15} aria-hidden="true" />
                  Helpdesk phone
                </span>
                <span className="contact-directory__val">{DEMO_CONTACT_INFO.phone}</span>
              </div>

              <div className="contact-directory__row">
                <span className="contact-directory__key">
                  <Clock size={15} aria-hidden="true" />
                  Office hours
                </span>
                <span className="contact-directory__val">{DEMO_CONTACT_INFO.hours}</span>
              </div>

              <div className="contact-directory__row">
                <span className="contact-directory__key">
                  <MapPin size={15} aria-hidden="true" />
                  Campus
                </span>
                <span className="contact-directory__val">{DEMO_CONTACT_INFO.address}</span>
              </div>
            </div>
          </div>

          <div className="contact-shell__form-wrap">
            <h3 className="contact-form__title">Submit an Institutional Inquiry</h3>
            <p className="contact-form__note">
              Static preview — form entries test validation cleanly without transmitting externally.
            </p>

            <form
              className="contact-form"
              onSubmit={handleDemoSubmit}
              onChange={() => {
                if (submitPhase === 'sent') setSubmitPhase('idle');
              }}
            >
              <div className="contact-form__row">
                <div className="form-field">
                  <label htmlFor="contact-name" className="form-field__label">
                    Faculty / Staff Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    className="form-field__input"
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="contact-dept" className="form-field__label">
                    Department
                  </label>
                  <input
                    id="contact-dept"
                    type="text"
                    className="form-field__input"
                    placeholder="e.g., CSE"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="contact-email" className="form-field__label">
                  Institutional Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  className="form-field__input"
                  placeholder="name@mictech.edu.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="contact-message" className="form-field__label">
                  Inquiry Details
                </label>
                <textarea
                  id="contact-message"
                  className="form-field__textarea"
                  placeholder="Ask about faculty leave workflows, class-cover setup, or departmental onboarding..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>

              {errorMsg && (
                <div className="contact-preview-alert" role="alert">
                  <span>{errorMsg}</span>
                </div>
              )}

              {submitPhase === 'sent' && (
                <div className="contact-preview-alert" role="status" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
                  <AnimatedCheckmark size={22} color="#10b981" />
                  <span>Inquiry confirmation recorded cleanly.</span>
                </div>
              )}

              <div>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={submitPhase === 'sending'}
                  className={
                    submitPhase === 'sending'
                      ? 'ui-btn--progress'
                      : submitPhase === 'sent'
                      ? 'ui-btn--success'
                      : ''
                  }
                >
                  {submitPhase === 'sending' ? (
                    <>
                      Sending Preview...
                      <span className="ui-btn__progress-bar" aria-hidden="true" />
                    </>
                  ) : submitPhase === 'sent' ? (
                    <>
                      <AnimatedCheckmark size={16} color="currentColor" />
                      Inquiry Previewed
                    </>
                  ) : (
                    <>
                      <Send size={15} aria-hidden="true" />
                      Send Inquiry Preview
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
