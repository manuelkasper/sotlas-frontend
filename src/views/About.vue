<template>
  <PageLayout>
    <template v-slot:title>About</template>

    <template v-slot:default>
      <section class="section">
        <div class="container content">
          <p>SOTA Atlas (SOTLAS) is created and maintained by Manuel Kasper, HB9DQM (<a href="mailto:mk@neon1.net">mk@neon1.net</a>).</p>

          <p>Code contributed by:
            <a href="https://github.com/m1hax">@m1hax</a>,
            <a href="https://github.com/summitsontheair">@summitsontheair</a>,
            <a href="https://github.com/vk3arr">@vk3arr</a>,
            Simon G4TJC,
            <a href="https://github.com/g84ycm">@g84ycm</a>,
            <a href="https://github.com/benmarwick">@benmarwick</a>,
            <a href="https://github.com/roleohibachi">@roleohibachi</a>,
            Michal OM1PU,
            Octavian ER1SKI,
            <a href="https://gitlab.com/N0QLR">Shane N0QLR</a>,
            <a href="https://github.com/majkrzak">@majkrzak</a>,
            Mirek OK1CYC,
            <a href="https://github.com/jj1xgo">@jj1xgo</a>,
            <a href="https://github.com/jeffkowalski">@jeffkowalski</a>
          </p>

          <p>
            Summit database © 2002-2026 Summits on the Air.<br />
            Summits on the Air, SOTA and the SOTA Logo are trademarks of the Programme.
          </p>

          <p>
            The source code of SOTLAS is available on <a href="https://github.com/manuelkasper/sotlas-frontend"><font-awesome-icon :icon="['fab', 'github']" size="lg" /> GitHub</a>.
          </p>

          <p>Data sourced from:</p>
          <ul>
            <li><a href="https://www.sotadata.org.uk">SOTA Database</a></li>
            <li><a href="https://sotawatch.sota.org.uk">SOTAwatch</a></li>
            <li><a href="https://en.wikipedia.org">Wikipedia</a></li>
            <li><a href="http://reversebeacon.net">Reverse Beacon Network</a></li>
            <li><a href="https://www.maptoolkit.org/">Maptoolkit</a></li>
          </ul>

          <p>
            Icons by <a href="https://icons8.com/">Icons8</a>.<br />
            Icons made by <a href="https://www.flaticon.com/authors/nikita-golubev" title="Nikita Golubev">Nikita Golubev</a> from <a href="https://www.flaticon.com/" title="Flaticon">www.flaticon.com</a> are licensed by <a href="https://creativecommons.org/licenses/by/3.0/" title="Creative Commons BY 3.0" target="_blank">CC 3.0 BY</a>
          </p>

          <p>Technologies used:</p>
          <ul>
            <li><a href="https://maptiler.com/">MapTiler</a></li>
            <li><a href="https://www.maptoolkit.org/">Maptoolkit</a></li>
            <li><a href="https://nodejs.org/">Node.js</a> server</li>
            <li>SPA built with <a href="https://vuejs.org">Vue.js</a>, <a href="https://vuex.vuejs.org">Vuex</a> and <a href="https://router.vuejs.org">Vue Router</a></li>
            <li><a href="https://buefy.org">Buefy</a> UI framework</li>
            <li>WebSocket</li>
          </ul>

          <p><strong>All information on this web site is provided “as is” without warranty of any kind. The operator of this web site makes no representations and disclaims all express, implied, and statutory warranties of any kind to any user and/or any third party, including as to accuracy, timeliness, completeness, merchantability, or fitness for any particular purpose. Use of this web site and the information contained therein is at the user’s sole risk.</strong></p>
        </div>
      </section>
    </template>
  </PageLayout>
</template>

<script>
import PageLayout from '../components/PageLayout.vue'

export default {
  components: { PageLayout },
  mounted () {
    document.title = 'About - SOTLAS'
  }
}
</script>
