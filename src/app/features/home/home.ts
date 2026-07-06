import { Component } from '@angular/core';
import { Reveal } from '../../shared/directives/reveal';
import { AsciiRaven } from '../../shared/components/ascii-raven/ascii-raven';
import { AsciiRavenMini } from '../../shared/components/ascii-raven-mini/ascii-raven-mini';

interface Project {
  title: string;
  description: string;
  tags: string[];
  image: string;
  link: string;
}

interface Technology {
  name: string;
  icon: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [Reveal, AsciiRaven, AsciiRavenMini],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly projects: Project[] = [
    {
      title: 'Gestión de Residuos',
      description:
        'Página para una empresa dedicada a la recolección y manejo responsable de residuos, comprometida con el medio ambiente.',
      tags: ['Angular', 'Node.js'],
      image: 'assets/img/proyecto-reciclaje.webp',
      link: 'https://recolectora-shadday.vercel.app/',
    },
    {
      title: 'Login y Signup',
      description:
        'Desarrollo de una aplicación con Java y Spring Boot que implementa un sistema funcional de registro e inicio de sesión de usuarios, incluyendo validación de datos, cifrado de contraseñas y persistencia en base de datos. El proyecto permitió aplicar conceptos fundamentales de autenticación y desarrollo backend.',
      tags: ['Java', 'Spring'],
      image: 'assets/img/proyecto-2.webp',
      link: 'https://github.com/CalosoLasso/login_and_signup',
    },
  ];

  protected readonly technologies: Technology[] = [
    { name: 'Angular', icon: 'assets/icons/technology/angular.svg' },
    { name: 'JavaScript', icon: 'assets/icons/technology/javascript.svg' },
    { name: 'Node.js', icon: 'assets/icons/technology/nodejs.svg' },
    { name: 'Java', icon: 'assets/icons/technology/java.svg' },
    { name: 'Spring', icon: 'assets/icons/technology/spring.svg' },
    { name: 'Git', icon: 'assets/icons/technology/git.svg' },
  ];
}
