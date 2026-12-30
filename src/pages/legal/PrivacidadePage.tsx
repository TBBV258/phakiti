import { Link } from 'react-router-dom'
import { LayoutLegal, Seccao } from './comum'
import { ENTIDADE } from './constantes'

const INDICE: [string, string][] = [
  ['ambito', 'Âmbito e responsáveis'],
  ['dados', 'Dados que tratamos'],
  ['finalidades', 'Finalidades e fundamentos'],
  ['clientes', 'Dados dos clientes finais'],
  ['partilha', 'Partilha e subcontratantes'],
  ['transferencias', 'Alojamento e transferências'],
  ['conservacao', 'Conservação'],
  ['seguranca', 'Segurança'],
  ['direitos', 'Os seus direitos'],
  ['cookies', 'Armazenamento local'],
  ['menores', 'Menores'],
  ['alteracoes', 'Alterações'],
  ['contactos', 'Contactos'],
]

export default function PrivacidadePage() {
  return (
    <LayoutLegal titulo="Política de Privacidade" indice={INDICE}>
      <Seccao id="ambito" titulo="1. Âmbito e responsáveis">
        <p>
          Esta Política explica como tratamos os dados pessoais na plataforma <strong>Phakiti</strong>, explorada por{' '}
          {ENTIDADE.nome}, NUIT {ENTIDADE.nuit}, com sede em {ENTIDADE.sede}.
        </p>
        <ul>
          <li>
            <strong>Dados das contas</strong> (utilizadores das instituições): o Phakiti é o responsável pelo tratamento.
          </li>
          <li>
            <strong>Dados dos clientes finais</strong> (pessoas e grupos a quem as instituições concedem crédito): a{' '}
            <strong>instituição</strong> é a responsável pelo tratamento; o Phakiti trata-os apenas por conta e segundo as
            instruções da instituição.
          </li>
        </ul>
        <p>
          {/* TODO(confirmar): enquadramento legal exacto com jurista */}
          Aplicamos os princípios de protecção de dados previstos na legislação moçambicana, incluindo a Constituição da
          República e a Lei das Transacções Electrónicas (Lei n.º 3/2017, de 9 de Janeiro), e as boas práticas
          internacionais.
        </p>
      </Seccao>

      <Seccao id="dados" titulo="2. Dados que tratamos">
        <ul>
          <li><strong>Conta:</strong> nome, email, palavra-passe (guardada cifrada), perfil e permissões.</li>
          <li><strong>Instituição:</strong> denominação, NUIT, registo no Banco de Moçambique, telefone e morada.</li>
          <li>
            <strong>Dispositivos e acessos:</strong> tipo e nome do dispositivo, um identificador criptográfico gerado no
            próprio dispositivo, datas de registo e último acesso, e registos de auditoria (quem alterou o quê e quando).
          </li>
          <li>
            <strong>Clientes finais (introduzidos pela instituição):</strong> identificação (nome, BI, NUIT, data de
            nascimento), contactos, morada, actividade e rendimento declarado, referências pessoais, documentos (BI,
            declaração do bairro, registo criminal quando exigido, prova de bens), empréstimos, pagamentos e cobranças.
          </li>
        </ul>
      </Seccao>

      <Seccao id="finalidades" titulo="3. Finalidades e fundamentos">
        <ul>
          <li>Prestar o serviço contratado e gerir a conta, o período de teste e as licenças (execução do contrato).</li>
          <li>Garantir a segurança: controlo de dispositivos, isolamento entre instituições e auditoria (interesse legítimo e obrigações legais).</li>
          <li>Enviar avisos sobre a conta, o fim do teste e alterações relevantes (execução do contrato).</li>
          <li>Cumprir obrigações legais e responder a pedidos de autoridades competentes.</li>
        </ul>
        <p>Não vendemos dados pessoais nem os usamos para publicidade.</p>
      </Seccao>

      <Seccao id="clientes" titulo="4. Dados dos clientes finais">
        <p>Quanto aos dados dos clientes finais, o Phakiti compromete-se a:</p>
        <ul>
          <li>Tratá-los apenas para prestar o serviço à instituição e nunca para fins próprios.</li>
          <li>Mantê-los isolados dos de outras instituições e acessíveis só aos utilizadores autorizados da instituição.</li>
          <li>Guardar os documentos em armazenamento privado, acessível apenas por ligações temporárias.</li>
          <li>Apoiar a instituição a responder aos pedidos dos titulares e a comunicar incidentes de segurança.</li>
        </ul>
        <p>
          Cabe à instituição informar os seus clientes sobre o tratamento, ter fundamento legal para recolher os dados e
          documentos, e responder aos pedidos de acesso, rectificação ou eliminação.
        </p>
      </Seccao>

      <Seccao id="partilha" titulo="5. Partilha e subcontratantes">
        <p>Recorremos a prestadores que tratam dados por nossa conta, com obrigações de confidencialidade e segurança:</p>
        <ul>
          <li><strong>Supabase</strong> — base de dados, autenticação e armazenamento de ficheiros.</li>
          <li><strong>GitHub Pages</strong> — alojamento da aplicação web (não guarda dados das contas).</li>
          <li>
            <strong>Plausible Analytics</strong> — estatísticas de visitas, só nas páginas públicas (início, entrada,
            registo, termos e privacidade). Não usa cookies, não guarda o endereço IP nem identifica visitantes, e nunca
            corre dentro do portal.
          </li>
          <li>{/* TODO(confirmar): fornecedores de email/SMS */}Fornecedores de envio de email e SMS, quando activados.</li>
        </ul>
        <p>Só partilhamos dados com autoridades quando a lei o exige.</p>
      </Seccao>

      <Seccao id="transferencias" titulo="6. Alojamento e transferências internacionais">
        <p>
          {/* TODO(confirmar): região definitiva de alojamento e garantias contratuais */}
          Os dados são alojados em centros de dados fora de Moçambique (actualmente na região Ásia-Pacífico — Singapura),
          com cifragem em trânsito e em repouso. Sempre que houver transferência internacional, adoptamos garantias
          contratuais e técnicas adequadas.
        </p>
      </Seccao>

      <Seccao id="conservacao" titulo="7. Conservação">
        <ul>
          <li>Dados da conta: enquanto a conta estiver activa e, depois, pelo prazo necessário a obrigações legais e contabilísticas.</li>
          <li>Registos de operações financeiras e de auditoria: não são alterados nem apagados durante o prazo legal de conservação.</li>
          <li>Reclamações: pelo menos 5 anos.</li>
          <li>{/* TODO(confirmar): prazos legais por tipo de documento */}Restantes dados dos clientes finais: segundo as instruções da instituição e os prazos legais aplicáveis.</li>
        </ul>
      </Seccao>

      <Seccao id="seguranca" titulo="8. Segurança">
        <ul>
          <li>Ligações cifradas (HTTPS) e palavras-passe guardadas com hash.</li>
          <li>Acesso só a partir de dispositivos registados (até 1 PC, 2 telemóveis e 1 tablet por utilizador).</li>
          <li>Isolamento por instituição na base de dados e permissões por perfil.</li>
          <li>Registo de auditoria de todas as alterações, com utilizador, dispositivo, valores anteriores e novos.</li>
          <li>Cópias de segurança regulares.</li>
        </ul>
        <p>Em caso de incidente que afecte dados pessoais, informamos as instituições afectadas sem demora injustificada.</p>
      </Seccao>

      <Seccao id="direitos" titulo="9. Os seus direitos">
        <p>
          Pode pedir acesso, rectificação, actualização ou eliminação dos seus dados, e opor-se a tratamentos que não sejam
          necessários. Os pedidos sobre a sua conta são enviados para {ENTIDADE.emailPrivacidade}. Os clientes finais devem
          dirigir os pedidos à instituição de crédito com quem se relacionam.
        </p>
        <p>Alguns dados não podem ser apagados enquanto a lei exigir a sua conservação (por exemplo, registos financeiros).</p>
      </Seccao>

      <Seccao id="cookies" titulo="10. Armazenamento local e cookies">
        <p>
          A aplicação guarda no seu navegador a sessão de autenticação, a chave privada do dispositivo (que nunca sai do
          dispositivo) e dados para funcionamento sem internet. Não usamos cookies de publicidade nem de rastreio de
          terceiros. As estatísticas de visitas das páginas públicas (Plausible) não usam cookies nem armazenamento local.
        </p>
      </Seccao>

      <Seccao id="menores" titulo="11. Menores">
        <p>A plataforma destina-se a profissionais e instituições. Não se destina a menores de 18 anos.</p>
      </Seccao>

      <Seccao id="alteracoes" titulo="12. Alterações">
        <p>
          Podemos actualizar esta Política. As alterações relevantes são comunicadas na plataforma. Consulte também os{' '}
          <Link to="/termos" className="text-primary hover:underline">
            Termos e Condições
          </Link>
          .
        </p>
      </Seccao>

      <Seccao id="contactos" titulo="13. Contactos">
        <p>
          Questões de privacidade: {ENTIDADE.emailPrivacidade} · {ENTIDADE.sede}.
        </p>
      </Seccao>
    </LayoutLegal>
  )
}
