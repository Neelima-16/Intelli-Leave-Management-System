import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Mail, MapPin, Phone } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { DEMO_CONTACT_INFO } from '../../data/landingData';
import './Footer.css';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div>
            <BrandLogo compact />
            <p className="site-footer__tagline">
              Official institutional faculty leave administration and class-cover coordination
              portal designed for the DVR &amp; Dr. HS MIC College of Technology digital ecosystem.
            </p>
            <span className="site-footer__badge">
              <GraduationCap size={14} aria-hidden="true" />
              Final-Year B.Tech Project · Autonomous Campus Portal
            </span>
          </div>

          <div>
            <h3 className="site-footer__heading">Portal</h3>
            <ul className="site-footer__list">
              <li>
                <Link to="/#home" className="site-footer__link">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/#about" className="site-footer__link">
                  About System
                </Link>
              </li>
              <li>
                <Link to="/#features" className="site-footer__link">
                  Core Features
                </Link>
              </li>
              <li>
                <Link to="/developers" className="site-footer__link">
                  Developers
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="site-footer__heading">Governance</h3>
            <ul className="site-footer__list">
              <li>
                <Link to="/#workflow" className="site-footer__link">
                  Approval Workflow
                </Link>
              </li>
              <li>
                <Link to="/#about" className="site-footer__link">
                  Institutional Roles
                </Link>
              </li>
              <li>
                <Link to="/login" className="site-footer__link">
                  Portal Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="site-footer__heading">Institution</h3>
            <ul className="site-footer__list">
              <li>
                <Link to="/#contact" className="site-footer__link">
                  Helpdesk Contact
                </Link>
              </li>
              <li className="site-footer__link">Faculty · HOD · Principal</li>
              <li className="site-footer__link">Institutional Portal</li>
            </ul>
          </div>
        </div>

        <div className="site-footer__contact-strip" aria-label="Demo Institutional Contact Strip">
          <div className="site-footer__contact-item">
            <span className="site-footer__contact-icon" aria-hidden="true">
              <Mail size={16} />
            </span>
            <span>{DEMO_CONTACT_INFO.email}</span>
          </div>
          <div className="site-footer__contact-item">
            <span className="site-footer__contact-icon" aria-hidden="true">
              <Phone size={16} />
            </span>
            <span>{DEMO_CONTACT_INFO.phone}</span>
          </div>
          <div className="site-footer__contact-item">
            <span className="site-footer__contact-icon" aria-hidden="true">
              <MapPin size={16} />
            </span>
            <span>Kanchikacherla, AP, India (Demo)</span>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p>
            © {new Date().getFullYear()} Intelli Leave Management System · DVR &amp; Dr. HS MIC
            College of Technology.
          </p>
          <div className="site-footer__legal-links">
            <span>Academic Prototype</span>
            <span>MIC College Portal</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
